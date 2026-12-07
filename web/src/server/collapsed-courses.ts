import { createServerFn } from "@tanstack/solid-start";
import * as v from "valibot";
import {
  listCollapsedCourses,
  markCourseCollapsed,
  markCourseExpanded,
  requireUser,
} from "@week0/db/data";
import { logger } from "~/lib/logger";

const log = logger.child({ scope: "collapsed-courses" });

const SlugSchema = v.object({
  courseSlug: v.pipe(v.string(), v.minLength(1)),
});

export const loadCollapsedCourses = createServerFn({ method: "GET" }).handler(
  async (): Promise<string[]> => {
    const user = await requireUser();
    const slugs = await listCollapsedCourses(user.id);
    log.info({ userId: user.id, count: slugs.length }, "loadCollapsedCourses");
    return slugs;
  },
);

export const collapseCourse = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SlugSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    await markCourseCollapsed(user.id, data.courseSlug);
    return { ok: true };
  });

export const expandCourse = createServerFn({ method: "POST" })
  .validator((data: unknown) => v.parse(SlugSchema, data))
  .handler(async ({ data }) => {
    const user = await requireUser();
    await markCourseExpanded(user.id, data.courseSlug);
    return { ok: true };
  });
