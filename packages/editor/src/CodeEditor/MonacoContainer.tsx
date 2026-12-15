import type { JSX } from "solid-js";

export function MonacoContainer(props: {
  class?: string;
  width?: string;
  height?: string;
  children: JSX.Element;
}): JSX.Element {
  return (
    <div
      class={`relative min-w-0 min-h-0 overflow-hidden ${props.class ?? ""}`}
      style={{
        width: props.width,
        height: props.height,
        // Keep Monaco's internal `.monaco-editor { width: Npx }` from
        // leaking upward as an intrinsic-width demand on a flex parent.
        // Monaco's own ResizeObserver still measures this wrapper's
        // size unchanged, so automatic layout keeps working.
        contain: "inline-size",
      }}
    >
      {props.children}
    </div>
  );
}
