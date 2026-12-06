import { Show, type JSX } from "solid-js";
import { AiOutlineInfoCircle } from "solid-icons/ai/AiOutlineInfoCircle";
import { AiFillStar } from "solid-icons/ai/AiFillStar";
import { AiFillWarning } from "solid-icons/ai/AiFillWarning";

export type NoteVariant = "normal" | "info" | "important" | "warning";

export type NoteProps = {
  variant?: NoteVariant;
  /** Overrides the variant's default header label. Pass "" to hide. */
  title?: string;
  children: JSX.Element;
  class?: string;
};

type VariantStyle = {
  container: string;
  icon: () => JSX.Element;
  defaultTitle: string;
  titleClass: string;
};

const VARIANTS: Record<NoteVariant, VariantStyle> = {
  normal: {
    container:
      "border-l-app-border bg-background-offset text-foreground",
    icon: () => <></>,
    defaultTitle: "",
    titleClass: "text-foreground",
  },
  info: {
    container: "border-l-diagnostic-info bg-background-offset text-foreground",
    icon: () => (
      <AiOutlineInfoCircle class="h-4 w-4 text-diagnostic-info" />
    ),
    defaultTitle: "Info",
    titleClass: "text-diagnostic-info",
  },
  important: {
    container: "border-l-primary bg-interactive-active text-foreground",
    icon: () => <AiFillStar class="h-4 w-4 text-primary" />,
    defaultTitle: "Important",
    titleClass: "text-primary",
  },
  warning: {
    container: "border-l-diagnostic-error bg-background-offset text-foreground",
    icon: () => <AiFillWarning class="h-4 w-4 text-diagnostic-error" />,
    defaultTitle: "Warning",
    titleClass: "text-diagnostic-error",
  },
};

export function Note(props: NoteProps) {
  const v = (): VariantStyle => VARIANTS[props.variant ?? "normal"];
  const title = () =>
    props.title === undefined ? v().defaultTitle : props.title;
  const showHeader = () => title().length > 0;

  return (
    <aside
      role="note"
      class={`not-prose my-2 rounded-md border-l-4 px-4 py-3 text-sm ${v().container} ${props.class ?? ""}`}
    >
      <Show when={showHeader()}>
        <header
          class={`mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${v().titleClass}`}
        >
          {v().icon()}
          <span>{title()}</span>
        </header>
      </Show>
      <div class="leading-relaxed">{props.children}</div>
    </aside>
  );
}
