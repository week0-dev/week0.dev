/** Context attached to every tutor prompt bundle so the model can reason
 * about where the student is in the course, what's before and after this
 * lesson, and where to go for more. The route populates it from the
 * content index + session summary before building a bundle. */
export type CourseContext = {
  /** Inlined compact index of the current chapter: one line per lesson in
   * chapter order, title + (optional) conceptSummary. No lesson bodies. The
   * full course index is left to llmsTxtUrl for models that can fetch. */
  chapterIndex?: string;
  /** Canonical human-readable URL of this lesson. */
  lessonUrl?: string;
  /** Importance tier of this lesson (essential / useful / niche). */
  importance?: string;
  /** Fetchable full course index (llms.txt). For models that can fetch. */
  llmsTxtUrl?: string;
  /** Fetchable author FAQ markdown. */
  faqUrl?: string;
  /** Titles of lessons this student has completed, when signed in. */
  completedLessons?: readonly string[];
};

export function attr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

export function courseContextBlocks(ctx: CourseContext): string[] {
  const out: string[] = [];
  if (ctx.chapterIndex?.trim()) {
    out.push(
      "<chapter_index>",
      ctx.chapterIndex.trim(),
      "</chapter_index>",
      "",
    );
  }
  if (ctx.completedLessons?.length) {
    out.push(
      "<completed_lessons>",
      ...ctx.completedLessons.map((t) => `- ${t}`),
      "</completed_lessons>",
      "",
    );
  }
  const links = [
    ctx.llmsTxtUrl && `Full course index: ${ctx.llmsTxtUrl}`,
    ctx.faqUrl && `Author FAQ (opinions, reasons, exceptions): ${ctx.faqUrl}`,
  ].filter(Boolean) as string[];
  if (links.length) {
    out.push(
      "If you can fetch URLs, these may help. If you can't, reason from what's here.",
      ...links,
      "",
    );
  }
  return out;
}

export function lessonBlock(
  title: string | undefined,
  markdown: string,
  ctx: CourseContext,
): string[] {
  const attrs = [
    title && `title="${attr(title)}"`,
    ctx.importance && `importance="${attr(ctx.importance)}"`,
    ctx.lessonUrl && `url="${attr(ctx.lessonUrl)}"`,
  ]
    .filter(Boolean)
    .join(" ");
  return [
    attrs ? `<lesson ${attrs}>` : "<lesson>",
    markdown.trim(),
    "</lesson>",
    "",
  ];
}
