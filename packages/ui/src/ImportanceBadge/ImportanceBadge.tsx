export type LessonImportance = "essential" | "useful" | "niche";

const label: Record<LessonImportance, string> = {
  essential: "Essential",
  useful: "Useful",
  niche: "Niche",
};

const cls: Record<LessonImportance, string> = {
  essential: "border-foreground-muted text-primary",
  useful: "border-foreground-subtle text-foreground-muted",
  niche: "border-foreground-subtle text-foreground-subtle",
};

export type ImportanceBadgeProps = {
  importance: LessonImportance;
  class?: string;
};

export function ImportanceBadge(props: ImportanceBadgeProps) {
  return (
    <span
      class={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${cls[props.importance]} ${props.class ?? ""}`}
    >
      {label[props.importance]}
    </span>
  );
}
