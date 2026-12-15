import { Link } from "@tanstack/solid-router";

export type LessonLinkProps = {
  /** Unprefixed in-app path, e.g. `/units/x/y/z`. */
  href: string;
  unitTitle: string;
  chapterTitle: string;
  lessonTitle: string;
};

export function LessonLink(props: LessonLinkProps) {
  return (
    <Link
      to={props.href}
      class="not-prose inline-flex items-center gap-1.5 rounded-md border border-app-border px-2 py-0.5 align-baseline text-sm no-underline transition-colors hover:border-accent-primary hover:bg-background-offset focus:border-accent-primary focus:outline-none"
    >
      <span class="text-foreground-muted">{props.unitTitle}</span>
      <span class="text-foreground-subtle">›</span>
      <span class="text-foreground-muted">{props.chapterTitle}</span>
      <span class="text-foreground-subtle">›</span>
      <span class="font-medium text-accent-primary">{props.lessonTitle}</span>
    </Link>
  );
}
