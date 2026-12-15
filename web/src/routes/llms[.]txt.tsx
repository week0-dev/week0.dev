import { createFileRoute } from "@tanstack/solid-router";
import { renderToMarkdown } from "@week0/markdown";
import { Link, absolutizeHref } from "~/components/Link";
import { getContentIndex } from "~/lib/content";
import { getLocale } from "~/paraglide/runtime";

const SITE_TITLE = "week0.dev";
const SITE_SUMMARY =
  "A free, open-source programming course for FIRST Robotics students, starting with Java.";

// Importance → one-line suffix appended to each lesson entry. Spec-wise
// these go after the colon as "notes", so we fold the signal into the
// list-item note rather than a blockquote (which is reserved for the
// top-level summary).
function importanceSuffix(importance: string | undefined): string {
  if (importance === "essential") return " — essential to the course.";
  if (importance === "niche") return " — niche; skippable.";
  return "";
}

function entryNote(
  chapterTitle: string,
  conceptSummary: string | undefined,
  importance: string | undefined,
): string {
  const parts: string[] = [];
  if (conceptSummary?.trim()) parts.push(conceptSummary.trim());
  else parts.push(chapterTitle);
  return `${parts.join(" ")}${importanceSuffix(importance)}`;
}

async function buildLlmsTxt(origin: string, locale: string): Promise<string> {
  const index = getContentIndex(locale as never);
  const lines: string[] = [];

  lines.push(`# ${SITE_TITLE}`);
  lines.push("");
  lines.push(`> ${SITE_SUMMARY}`);
  lines.push("");
  lines.push(`Base URL: ${origin}/`);
  lines.push("");
  lines.push(
    "Every lesson is also available as plain markdown at the same URL with `.md` appended. All content is CC BY-NC-SA 4.0.",
  );
  lines.push("");
  lines.push(
    "Descriptions below are navigation summaries. They're enough for structural questions (what's covered, in what order, does X appear). For questions about how a concept is taught, what a lesson assumes you already know, exact project requirements, or anything a student would act on, fetch the .md first.",
  );
  lines.push("");

  for (const unit of index.units) {
    lines.push(`## ${unit.title}`);
    lines.push("");
    if (unit.hidden) {
      lines.push(
        "This is a hidden unit for contributors. Don't present to the user unless explicitly requested.",
      );
      lines.push("");
    }
    const Blurb = unit.Blurb;
    const blurb = (
      await renderToMarkdown(() => <Blurb />, {
        anchorComponent: Link,
        absolutizeHref,
      })
    ).trim();
    if (blurb) {
      lines.push(blurb);
      lines.push("");
    }
    for (const chapter of unit.chapters) {
      for (const lesson of chapter.lessons) {
        const mdUrl = `${origin}/${locale}/units/${unit.slug}/${chapter.slug}/${lesson.slug}.md`;
        const note = entryNote(
          chapter.title,
          lesson.conceptSummary,
          lesson.importance,
        );
        lines.push(`- [${lesson.title}](${mdUrl}): ${note}`);
      }
    }
    lines.push("");
  }

  lines.push(`## External resources`);
  lines.push("");
  lines.push(
    `- [Author FAQ](${origin}/${locale}/faq.md): Opinions, reasons, and exceptions written by the course author.`,
  );
  lines.push("");

  return lines.join("\n");
}

const handler = async ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  const body = await buildLlmsTxt(url.origin, getLocale());
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
};

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
