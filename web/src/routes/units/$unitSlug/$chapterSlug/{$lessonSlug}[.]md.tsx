import { createFileRoute } from "@tanstack/solid-router";
import { renderToStringAsync } from "solid-js/web";
import { buildIndexableLesson, htmlToMarkdown } from "@learnrobotics/markdown";
import { MarkdownRenderContext } from "@learnrobotics/markdown/mdx";
import { CitationList, CitationsProvider } from "@learnrobotics/ui";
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
  const hit = findLesson(
    getContentIndex(getLocale()),
    params.unitSlug,
    params.chapterSlug,
    params.lessonSlug,
  );
  if (!hit) return new Response("lesson not found", { status: 404 });
  if (hit.lesson.kind === "quiz") {
    return new Response("quiz lessons have no markdown body", { status: 404 });
  }

  const Body = hit.lesson.Body;
  const html = await renderToStringAsync(() => (
    <MarkdownRenderContext.Provider value={true}>
      <CitationsProvider>
        <Body />
        <CitationList />
      </CitationsProvider>
    </MarkdownRenderContext.Provider>
  ));
  const lessonMarkdown = await htmlToMarkdown(html);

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
