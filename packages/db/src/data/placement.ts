import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../client";
import { logger } from "@week0/logging";
import { placementAttempt, placementPassed } from "../schema";

const log = logger.child({ scope: "placement" });

/** One answer in a placement attempt. `payload` is the raw UI draft
 *  (e.g. selected choice index, drag-reorder order, Monaco contents),
 *  mirroring the stored quiz answer shape so we can render history. */
export type PlacementAnswer = {
  questionId: string;
  correct: boolean;
  skipped: boolean;
  payload: unknown;
};

/** One row in `placement_attempt.result`. */
export type StoredPlacementAttempt = {
  placementTestId: string;
  startedAt: string;
  submittedAt: string;
  answers: readonly PlacementAnswer[];
  /** Lessons newly placement-passed by this attempt. */
  passedLessons: readonly string[];
};

export type PlacementAttemptRecord = {
  id: string;
  placementTestId: string;
  result: StoredPlacementAttempt;
  startedAt: number;
  submittedAt: number;
};

export type PlacementPassedRecord = {
  id: string;
  lessonId: string;
  placementTestId: string;
  questionId: string;
  attemptId: string;
  passedAt: number;
};

function toMs(d: Date | number): number {
  if (d instanceof Date) return d.getTime();
  const n = Number(d);
  return n < 1e12 ? n * 1000 : n;
}

export async function savePlacementAttempt(
  userId: string,
  result: StoredPlacementAttempt,
): Promise<PlacementAttemptRecord> {
  const id = crypto.randomUUID();
  const startedAt = new Date(result.startedAt);
  const submittedAt = new Date(result.submittedAt);
  const inserted = await getDb()
    .insert(placementAttempt)
    .values({
      id,
      userId,
      placementTestId: result.placementTestId,
      result: JSON.stringify(result),
      startedAt,
      submittedAt,
    })
    .returning();
  const row = inserted[0];
  if (!row) throw new Error("savePlacementAttempt: insert returned no row");
  log.info(
    {
      userId,
      placementTestId: result.placementTestId,
      id,
      correct: result.answers.filter((a) => a.correct).length,
      total: result.answers.length,
    },
    "savePlacementAttempt",
  );
  return {
    id: row.id,
    placementTestId: row.placementTestId,
    result,
    startedAt: toMs(row.startedAt),
    submittedAt: toMs(row.submittedAt),
  };
}

export async function listPlacementAttempts(
  userId: string,
  placementTestId?: string,
): Promise<PlacementAttemptRecord[]> {
  const where = placementTestId
    ? and(
        eq(placementAttempt.userId, userId),
        eq(placementAttempt.placementTestId, placementTestId),
      )
    : eq(placementAttempt.userId, userId);
  const rows = await getDb()
    .select()
    .from(placementAttempt)
    .where(where)
    .orderBy(desc(placementAttempt.submittedAt));
  return rows.map((row) => ({
    id: row.id,
    placementTestId: row.placementTestId,
    result: JSON.parse(row.result) as StoredPlacementAttempt,
    startedAt: toMs(row.startedAt),
    submittedAt: toMs(row.submittedAt),
  }));
}

export type PlacementPassedInsert = {
  lessonId: string;
  placementTestId: string;
  questionId: string;
  attemptId: string;
};

/**
 * Bulk insert of placement-passed lessons. Uses `onConflictDoNothing`
 * against the (user_id, lesson_id) unique index so repeated correct
 * attempts across placement tests are idempotent. Returns the set of
 * lesson ids that were *newly* recorded.
 */
export async function recordPlacementPassed(
  userId: string,
  entries: readonly PlacementPassedInsert[],
  passedAt: Date = new Date(),
): Promise<Set<string>> {
  if (entries.length === 0) return new Set();
  const rows = entries.map((e) => ({
    id: crypto.randomUUID(),
    userId,
    lessonId: e.lessonId,
    placementTestId: e.placementTestId,
    questionId: e.questionId,
    attemptId: e.attemptId,
    passedAt,
  }));
  const inserted = await getDb()
    .insert(placementPassed)
    .values(rows)
    .onConflictDoNothing({
      target: [placementPassed.userId, placementPassed.lessonId],
    })
    .returning({ lessonId: placementPassed.lessonId });
  const newly = new Set(inserted.map((r) => r.lessonId));
  log.info(
    { userId, requested: entries.length, inserted: newly.size },
    "recordPlacementPassed",
  );
  return newly;
}

export async function listPlacementPassed(
  userId: string,
): Promise<PlacementPassedRecord[]> {
  const rows = await getDb()
    .select()
    .from(placementPassed)
    .where(eq(placementPassed.userId, userId));
  return rows.map((row) => ({
    id: row.id,
    lessonId: row.lessonId,
    placementTestId: row.placementTestId,
    questionId: row.questionId,
    attemptId: row.attemptId,
    passedAt: toMs(row.passedAt),
  }));
}

export async function listPlacementPassedLessonIds(
  userId: string,
): Promise<Set<string>> {
  const rows = await getDb()
    .select({ lessonId: placementPassed.lessonId })
    .from(placementPassed)
    .where(eq(placementPassed.userId, userId));
  return new Set(rows.map((r) => r.lessonId));
}
