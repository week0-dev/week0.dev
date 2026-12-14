import type { JSX } from "solid-js";

export type CalloutKind = "note" | "warn" | "tip" | "opinion";

const borderClass: Record<CalloutKind, string> = {
  note: "border-l-diagnostic-info",
  warn: "border-l-diagnostic-error",
  tip: "border-l-diagnostic-success",
  opinion: "border-l-diagnostic-hint",
};

const label: Partial<Record<CalloutKind, string>> = {
  opinion: "Opinion",
};

export function Callout(props: { kind?: CalloutKind; children: JSX.Element }) {
  const kind = (): CalloutKind => props.kind ?? "note";
  return (
    <aside
      class={`my-4 rounded-r border-l-4 bg-background-offset px-4 py-3 text-sm ${borderClass[kind()]}`}
    >
      {label[kind()] ? <strong>{label[kind()]}:</strong> : null}
      {label[kind()] ? " " : null}
      {props.children}
    </aside>
  );
}
