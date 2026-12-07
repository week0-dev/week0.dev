import {
  sqliteTable,
  text,
  integer,
  index,
  primaryKey,
} from "drizzle-orm/sqlite-core";
import { user } from "./users";

export const collapsedCourse = sqliteTable(
  "collapsed_course",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    courseSlug: text("course_slug").notNull(),
    collapsedAt: integer("collapsed_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.courseSlug] }),
    index("collapsed_course_user_idx").on(t.userId),
  ],
);
