import { createSignal, type JSX } from "solid-js";

export type SpoilerProps = {
  children: JSX.Element;
  label?: string;
  class?: string;
  overlayClass?: string;
};

export function Spoiler(props: SpoilerProps) {
  const [revealed, setRevealed] = createSignal(false);
  return (
    <span class={`relative block ${props.class ?? ""}`}>
      <span class={revealed() ? undefined : "invisible"}>{props.children}</span>
      {!revealed() && (
        <button
          type="button"
          onClick={() => setRevealed(true)}
          class={`absolute flex cursor-pointer items-center justify-center rounded-md bg-background-offset font-sans text-primary transition-colors hover:bg-interactive-hover ${props.overlayClass ?? "inset-0"}`}
        >
          {props.label ?? "Click to reveal"}
        </button>
      )}
    </span>
  );
}
