import { Show } from "solid-js";
import { useWorkbench } from "./context";

export function PanelContent(props: { readonly tabId: string }) {
  const ctx = useWorkbench();
  const entry = () => ctx.registry()[props.tabId];
  // Safety wrapper: `min-w-0 min-h-0 overflow-hidden` collapses the
  // panel content's min-content to 0 at this layer, so unbreakable
  // children (Monaco's `.monaco-editor width: Npx`, long paths in a
  // stack trace, `<pre>` without wrap, an input's intrinsic size,
  // PracticeField's explicit pixel sizing) can't bubble up as a
  // min-width demand on the Split's flex math. Without this, a drag
  // that would shrink an affected column past its content's min
  // instead grows the opposite column, pushing the workspace past
  // viewport. Declared `minWidth`/`minHeight` on the PanelEntry is
  // the primary stop; this is the backstop.
  //
  // `contain: inline-size` is the belt to that suspenders: `overflow-
  // hidden` only clips paint, but the browser still evaluates the
  // child's intrinsic inline size and lets a flex parent honor it.
  // Inline-size containment severs that upward influence entirely —
  // whatever the panel renders, its inline size is determined by this
  // wrapper's own `w-full`, not by anything inside it.
  return (
    <div
      class="relative flex h-full w-full min-h-0 min-w-0 overflow-hidden"
      style={{ contain: "inline-size" }}
    >
      <Show
        when={entry()}
        // `keyed` is load-bearing: without it, Show's non-keyed `condition`
        // memo only fires on truthy↔falsy transitions, so switching from one
        // registered tab to another (both truthy entries) never re-invokes
        // this children function, leaving stale content JSX in the DOM.
        keyed
        // No fallback: orphaned tab ids (e.g. a persisted layout that
        // outlived its registering component) render as blank rather than
        // a loud "No panel registered" warning. If the registering
        // component later mounts and calls `registerPanel`, the tab's
        // content reappears without a remount.
      >
        {(e) => e.content()}
      </Show>
    </div>
  );
}
