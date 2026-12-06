import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { user } from "./users";

/**
 * One row per placement test attempt. `result` is a JSON-encoded
 * PlacementAttemptResult (shape in data/placement.ts). The placement
 * flow is intentionally not sharing the `quiz_result` table — the
 * attempt record carries per-question answers *and* which covers[]
 * lessons were marked, so it's a self-contained artifact for showing
 * history to the learner.
 */
export const placementAttempt = sqliteTable(
  "placement_attempt",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    placementTestId: text("placement_test_id").notNull(),
    result: text("result").notNull(),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    submittedAt: integer("submitted_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [
    index("placement_attempt_user_test_idx").on(t.userId, t.placementTestId),
  ],
);

/**
 * Materialized set of lessons the user has placed out of. One row per
 * (user, lesson) — unique index enforces that a lesson can only be
 * placement-passed once; later attempts against the same question are
 * ignored at the data layer.
 */
export const placementPassed = sqliteTable(
  "placement_passed",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    lessonId: text("lesson_id").notNull(),
    placementTestId: text("placement_test_id").notNull(),
    questionId: text("question_id").notNull(),
    attemptId: text("attempt_id").notNull(),
    passedAt: integer("passed_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [
    uniqueIndex("placement_passed_user_lesson_uq").on(t.userId, t.lessonId),
    index("placement_passed_user_idx").on(t.userId),
  ],
);
