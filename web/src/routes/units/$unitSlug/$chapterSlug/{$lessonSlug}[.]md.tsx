import { createFileRoute } from "@tanstack/solid-router";
import { buildIndexableLesson, renderToMarkdown } from "@week0/markdown";
import { CitationList, CitationsProvider } from "@week0/ui";
import { content } from "@week0/content";
import type { LessonKind } from "@week0/content";
import { Link, absolutizeHref } from "~/components/Link";
import { findLesson, getContentIndex } from "~/lib/content";
import { getLocale, localizeHref } from "~/paraglide/runtime";

// Public, clean-markdown view of a lesson. Linked from /llms.txt and from
// the HTML page's `<link rel="alternate" type="text/markdown">`. The
// opinionated tutor bundle (system prompt + course index + completion
// summary) lives at `/api/content/md/.../lesson` and is what the website's
// "Copy as LLM prompt" button fetches.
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
  ) as
    | {
        unit: { slug: string };
        chapter: { slug: string };
        lesson: { slug: string; kind: LessonKind; title: string };
      }
    | undefined;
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

  const payload = buildIndexableLesson({
    lessonTitle: hit.lesson.title,
    lessonMarkdown,
    lessonUrl,
    lessonKind: hit.lesson.kind,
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
  "/units/$unitSlug/$chapterSlug/{$lessonSlug}.md",
)({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
