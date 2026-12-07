import { and, eq } from "drizzle-orm";
import { getDb } from "../client";
import { logger } from "../log";
import { collapsedCourse } from "../schema";

const log = logger.child({ scope: "collapsed-course" });

export async function listCollapsedCourses(userId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ courseSlug: collapsedCourse.courseSlug })
    .from(collapsedCourse)
    .where(eq(collapsedCourse.userId, userId));
  return rows.map((r) => r.courseSlug);
}

export async function markCourseCollapsed(
  userId: string,
  courseSlug: string,
): Promise<void> {
  await getDb()
    .insert(collapsedCourse)
    .values({ userId, courseSlug, collapsedAt: new Date() })
    .onConflictDoNothing();
  log.info({ userId, courseSlug }, "markCourseCollapsed");
}

export async function markCourseExpanded(
  userId: string,
  courseSlug: string,
): Promise<void> {
  await getDb()
    .delete(collapsedCourse)
    .where(
      and(
        eq(collapsedCourse.userId, userId),
        eq(collapsedCourse.courseSlug, courseSlug),
      ),
    );
  log.info({ userId, courseSlug }, "markCourseExpanded");
}
