import type { JSX } from "solid-js";
import { WarningIcon } from "@week0/icons/WarningIcon";

export type CalloutKind = "note" | "warn" | "tip" | "opinion" | "important";

type KindStyle = {
  border: string;
  bg?: string;
  label?: string;
  labelClass?: string;
  icon?: () => JSX.Element;
};

const STYLES: Record<CalloutKind, KindStyle> = {
  note: { border: "border-l-diagnostic-info" },
  warn: { border: "border-l-diagnostic-error" },
  tip: { border: "border-l-diagnostic-success" },
  opinion: { border: "border-l-diagnostic-hint", label: "Opinion" },
  important: {
    border: "border-l-diagnostic-warning",
    bg: "bg-diagnostic-warning/10",
    label: "Important",
    labelClass: "text-diagnostic-warning",
    icon: () => <WarningIcon class="h-4 w-4 text-diagnostic-warning" />,
  },
};

export function Callout(props: { kind?: CalloutKind; children: JSX.Element }) {
  const kind = (): CalloutKind => props.kind ?? "note";
  const style = (): KindStyle => STYLES[kind()];
  return (
    <aside
      class={`my-4 rounded-r border-l-4 ${style().bg ?? "bg-background-offset"} px-4 py-3 text-sm ${style().border}`}
    >
      {style().icon ? (
        <header
          class={`mb-1 flex items-center gap-1.5 font-semibold ${style().labelClass ?? ""}`}
        >
          {style().icon?.()}
          {style().label ? <span>{style().label}</span> : null}
        </header>
      ) : style().label ? (
        <>
          <strong>{style().label}:</strong>{" "}
        </>
      ) : null}
      {props.children}
    </aside>
  );
}
