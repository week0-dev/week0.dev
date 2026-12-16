import { createFileRoute } from "@tanstack/solid-router";
import {
  buildReadingCopyBundle,
  buildCodePromptBundle,
  renderToMarkdown,
  type CourseContext,
} from "@week0/markdown";
import { CitationList, CitationsProvider } from "@week0/ui";
import {
  listLessonsFinished,
  requireUser,
  summarizeSession,
} from "@week0/db/data";
import { iterLessons } from "@week0/metadata/tree";
import { content } from "@week0/content";
import { Link, absolutizeHref } from "~/components/Link";
import { findLesson, getContentIndex } from "~/lib/content";
import { getLocale, localizeHref } from "~/paraglide/runtime";

function buildCompactChapterIndex(
  locale: string,
  unitSlug: string,
  chapterSlug: string,
): string {
  const index = getContentIndex(locale as never);
  const unit = index.units.find((u) => u.slug === unitSlug);
  const chapter = unit?.chapters.find((c) => c.slug === chapterSlug);
  if (!chapter) return "";
  return chapter.lessons
    .map((lesson) => {
      const summary = lesson.conceptSummary?.trim();
      const importance = lesson.importance;
      return summary
        ? `- ${lesson.title} [${importance}]: ${summary}`
        : `- ${lesson.title} [${importance}]`;
    })
    .join("\n");
}

type StudentState = { code?: string; output?: string };

async function parseStudentState(request: Request): Promise<StudentState> {
  if (request.method !== "POST") return {};
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object") return {};
    const raw = body as Record<string, unknown>;
    const out: StudentState = {};
    if (typeof raw.code === "string") out.code = raw.code;
    if (typeof raw.output === "string") out.output = raw.output;
    return out;
  } catch {
    return {};
  }
}

const handler = async ({
  request,
  params,
}: {
  request: Request;
  params: { unitSlug: string; chapterSlug: string; lessonSlug: string };
}) => {
  const locale = getLocale();
  const hit = findLesson(
    getContentIndex(locale),
    params.unitSlug,
    params.chapterSlug,
    params.lessonSlug,
  );
  if (!hit) return new Response("lesson not found", { status: 404 });

  if (hit.lesson.kind === "quiz") {
    return new Response("quiz lessons have no markdown body", { status: 404 });
  }
  const Body = await content.loadLessonBody(
    hit.unit.slug,
    hit.chapter.slug,
    hit.lesson.slug,
    locale,
  );
  // Mirror ReadingLesson's wrapper tree so components that depend on a
  // provider (currently <Citation>, which registers against <CitationsProvider>)
  // don't throw during the markdown projection render.
  const lessonMarkdown = await renderToMarkdown(
    () => (
      <CitationsProvider>
        <Body />
        <CitationList />
      </CitationsProvider>
    ),
    { anchorComponent: Link, absolutizeHref },
  );

  const url = new URL(request.url);
  const lessonPath = localizeHref(
    `/units/${params.unitSlug}/${params.chapterSlug}/${params.lessonSlug}`,
  );
  const lessonUrl = `${url.origin}${lessonPath}`;

  const user = await requireUser();
  const [summary, finished] = await Promise.all([
    summarizeSession(user),
    listLessonsFinished(user.id),
  ]);

  const completedLessons: string[] = [];
  for (const { lesson, unit, chapter } of iterLessons(
    getContentIndex(locale),
  )) {
    const id = `${unit.slug}/${chapter.slug}/${lesson.slug}`;
    if (finished.some((r) => r.lessonId === id)) {
      completedLessons.push(lesson.title);
    }
  }

  const ctx: CourseContext = {
    chapterIndex: buildCompactChapterIndex(
      locale,
      params.unitSlug,
      params.chapterSlug,
    ),
    lessonUrl,
    importance: hit.lesson.importance,
    llmsTxtUrl: `${url.origin}/llms.txt`,
    faqUrl: `${url.origin}/faq.md`,
    completedLessons,
  };

  const isCode =
    hit.lesson.kind === "code" ||
    hit.lesson.kind === "console" ||
    hit.lesson.kind === "practice" ||
    hit.lesson.kind === "wire" ||
    hit.lesson.kind === "simulate" ||
    hit.lesson.kind === "sim";

  const studentState = await parseStudentState(request);

  const payload = isCode
    ? buildCodePromptBundle({
        lessonTitle: hit.lesson.title,
        lessonMarkdown,
        systemPrompt: summary?.codeSystemPrompt ?? null,
        code: studentState.code,
        output: studentState.output,
        ...ctx,
      })
    : buildReadingCopyBundle({
        lessonTitle: hit.lesson.title,
        lessonMarkdown,
        systemPrompt: summary?.systemPrompt ?? null,
        ...ctx,
      });

  return new Response(payload, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
};

export const Route = createFileRoute(
  "/api/content/md/$unitSlug/$chapterSlug/$lessonSlug",
)({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
