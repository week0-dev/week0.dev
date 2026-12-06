import { Show } from "solid-js";
import { useWorkbench } from "./context";

export function PanelContent(props: { readonly tabId: string }) {
  const ctx = useWorkbench();
  const entry = () => ctx.registry()[props.tabId];
  return (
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
  );
}
