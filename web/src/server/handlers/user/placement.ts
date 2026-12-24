import { createServerFn } from "@tanstack/solid-start";
import * as v from "valibot";
import {
  listPlacementAttempts,
  listPlacementPassedLessonIds,
  recordPlacementPassed,
  requireUser,
  savePlacementAttempt,
  type PlacementAnswer,
  type PlacementAttemptRecord,
  type PlacementPassedInsert,
  type StoredPlacementAttempt,
} from "@week0/db/data";
import { content } from "@week0/content";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "placement" });

const LoadSchema = v.object({
  placementTestId: v.pipe(v.string(), v.minLength(1)),
});

export type LoadPlacementStateResponse = {
  passedLessonIds: string[];
  attempts: PlacementAttemptRecord[];
};

/** Thin loader for callers that only need the lesson-id set - the
 *  lesson route and anywhere `applyStatuses` is applied. Returns an
 *  empty array for anonymous users rather than throwing. */
export const loadPlacementPassedIds = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ lessonIds: string[] }> => {
    try {
      const user = await requireUser();
      const ids = await listPlacementPassedLessonIds(user.id);
      return { lessonIds: [...ids] };
    } catch {
      return { lessonIds: [] };
    }
  },
);

// `strict.output: false`: answer payloads are typed `unknown`, which Start's
// serializability check rejects. They're parsed JSON from D1 or the request.
export const loadPlacementState = createServerFn({
  method: "GET",
  strict: { output: false },
})
  .validator((data: unknown) => v.parse(LoadSchema, data))
  .handler(async ({ data }): Promise<LoadPlacementStateResponse> => {
    const user = await requireUser();
    const [passed, attempts] = await Promise.all([
      listPlacementPassedLessonIds(user.id),
      listPlacementAttempts(user.id, data.placementTestId),
    ]);
    return { passedLessonIds: [...passed], attempts };
  });

const ClientAnswerSchema = v.object({
  questionId: v.pipe(v.string(), v.minLength(1)),
  skipped: v.boolean(),
  payload: v.unknown(),
});

const SubmitSchema = v.object({
  placementTestId: v.pipe(v.string(), v.minLength(1)),
  startedAt: v.pipe(v.string(), v.minLength(1)),
  submittedAt: v.pipe(v.string(), v.minLength(1)),
  answers: v.array(ClientAnswerSchema),
});

export type SubmitPlacementResponse = {
  attemptId: string;
  /** Server-graded answers with authoritative `correct` + skipped flags. */
  answers: PlacementAnswer[];
  /** Lessons newly placement-passed by this attempt. */
  newlyPassedLessonIds: string[];
};

export const submitPlacementAttempt = createServerFn({
  method: "POST",
  strict: { output: false },
})
  .validator((data: unknown) => v.parse(SubmitSchema, data))
  .handler(async ({ data }): Promise<SubmitPlacementResponse> => {
    const user = await requireUser();
    const test = content.placement.get(data.placementTestId);
    if (!test) {
      throw new Error(`placement: unknown test id "${data.placementTestId}"`);
    }
    const entriesByQid = new Map(
      test.entries.map((e) => [e.question.id, e] as const),
    );

    const graded: PlacementAnswer[] = data.answers.map((a) => {
      const entry = entriesByQid.get(a.questionId);
      if (!entry) {
        return {
          questionId: a.questionId,
          skipped: a.skipped,
          correct: false,
          payload: a.payload,
        };
      }
      if (a.skipped) {
        return {
          questionId: a.questionId,
          skipped: true,
          correct: false,
          payload: null,
        };
      }
      return {
        questionId: a.questionId,
        skipped: false,
        correct: gradeAnswer(entry.question, a.payload),
        payload: a.payload,
      };
    });

    const passedInserts: PlacementPassedInsert[] = [];
    const seenLessons = new Set<string>();
    const attemptId = crypto.randomUUID();
    for (const answer of graded) {
      if (!answer.correct) continue;
      const entry = entriesByQid.get(answer.questionId);
      if (!entry) continue;
      for (const lessonId of entry.covers) {
        if (seenLessons.has(lessonId)) continue;
        seenLessons.add(lessonId);
        passedInserts.push({
          lessonId,
          placementTestId: test.id,
          questionId: answer.questionId,
          attemptId,
        });
      }
    }

    const passedLessons = [...seenLessons];
    const stored: StoredPlacementAttempt = {
      placementTestId: test.id,
      startedAt: data.startedAt,
      submittedAt: data.submittedAt,
      answers: graded,
      passedLessons,
    };
    const saved = await savePlacementAttempt(user.id, stored);
    // Rewrite inserts with the real attempt id now that the row exists.
    for (const ins of passedInserts) ins.attemptId = saved.id;
    const newly = await recordPlacementPassed(user.id, passedInserts);

    log.info(
      {
        userId: user.id,
        placementTestId: test.id,
        attemptId: saved.id,
        correct: graded.filter((a) => a.correct).length,
        skipped: graded.filter((a) => a.skipped).length,
        total: graded.length,
        newlyPassed: newly.size,
      },
      "submitPlacementAttempt",
    );
    return {
      attemptId: saved.id,
      answers: graded,
      newlyPassedLessonIds: [...newly],
    };
  });

/** Server-side re-grade of the client-submitted payload. For code-*
 *  question kinds that require executing a `test` closure or a Java
 *  runtime we fall back to the client's claim (defensive: closures
 *  survived the import graph, so we can call them). */
function gradeAnswer(
  question: import("@week0/content").QuizQuestion,
  payload: unknown,
): boolean {
  switch (question.kind) {
    case "multiple-choice": {
      const p = payload as { selected?: unknown } | null;
      return typeof p?.selected === "number" && p.selected === question.answer;
    }
    case "drag-to-reorder": {
      const p = payload as { order?: unknown } | null;
      if (!Array.isArray(p?.order)) return false;
      if (p.order.length !== question.items.length) return false;
      return p.order.every((v, i) => v === i);
    }
    case "code-markdown": {
      const p = payload as { content?: unknown } | null;
      if (typeof p?.content !== "string") return false;
      if (p.content.trim().length === 0) return false;
      try {
        return Boolean(question.test(p.content));
      } catch {
        return false;
      }
    }
    case "code-unit-test":
      return false;
  }
}
