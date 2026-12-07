import { createContext, useContext, type Accessor } from "solid-js";
import type { DropZone, PanelEntry, PanelLayout, PanelRegistry } from "./types";

export type ActiveDrop =
  | {
      readonly kind: "tab";
      readonly stackId: string;
      readonly zone: DropZone;
    }
  | {
      readonly kind: "tree";
      // Id of the node under the cursor: a sibling (for before/after) or
      // a container split/stack (for into).
      readonly targetId: string;
      readonly position: "before" | "after" | "into";
    };

/**
 * Options for `openPanel`. Omit all to use the defaults ("current
 * active stack", "activate on insert").
 */
export type OpenPanelOptions = {
  /** Target stack id. Defaults to the one holding the active tab. */
  readonly stackId?: string;
  /**
   * Register this entry under `id` before opening. Shortcut for
   * `registerPanel(id, entry); openPanel(id)`. Returns no disposer —
   * if you need unregistration, call `registerPanel` yourself.
   */
  readonly entry?: PanelEntry;
  /** Make the newly inserted tab active. Defaults to `true`. */
  readonly activate?: boolean;
};

export type WorkbenchContextValue = {
  /** Reactive accessor for the registry. Callers MUST call this each read
   * (don't destructure once at mount) — the caller passes a memoized
   * registry whose reference changes whenever any content/title thunk
   * does, and stale-destructured consumers render dead thunks. */
  readonly registry: Accessor<PanelRegistry>;
  /** Reactive accessor for the current layout, so children can compute the next tree. */
  readonly layout: Accessor<PanelLayout>;
  /** Emit a new layout to the parent. */
  readonly applyLayout: (next: PanelLayout) => void;
  /** Written by the hovered TabStack, read by the top-level dragEnd handler. */
  readonly activeDrop: Accessor<ActiveDrop | null>;
  readonly setActiveDrop: (next: ActiveDrop | null) => void;

  // ---- Imperative panel API --------------------------------------------
  // These four methods take ids only and are idempotent. They form the
  // *replay surface* for a future `@week0/events` WorkbenchSink —
  // playback can call them with just a `{ id }` payload, no closures.
  // Entry registration is deliberately separate from opening so the app
  // shell can register panels at boot and replay can resolve ids
  // afterward.

  /**
   * Register a dynamic panel entry under `id`. Returns a disposer that
   * unregisters. Replacing an existing dynamic id updates the entry
   * (useful during HMR); static prop-registry entries always win on id
   * collision, so persisted layouts stay deterministic.
   */
  readonly registerPanel: (id: string, entry: PanelEntry) => () => void;
  /**
   * Insert a tab referencing `id` into a stack and focus it. No-op if
   * the id is already present — focuses instead of duplicating.
   * Optionally registers the entry inline via `options.entry`.
   */
  readonly openPanel: (id: string, options?: OpenPanelOptions) => void;
  /** Remove every occurrence of `id` from the layout. Entry stays registered. */
  readonly closePanel: (id: string) => void;
  /** Focus an existing tab. No-op if `id` isn't in the layout. */
  readonly focusPanel: (id: string) => void;

  /**
   * Optional callback the consumer provides for reconstructing the
   * default layout from scratch (same callable the shell used to wire
   * to its old "Reset layout" toolbar button). The built-in Layout
   * panel reads this and renders a Reset button; when absent, the
   * Reset button is disabled.
   */
  readonly rebuildLayout?: () => PanelLayout;
};

export const WorkbenchContext = createContext<WorkbenchContextValue | null>(
  null,
);

export function useWorkbench(): WorkbenchContextValue {
  const ctx = useContext(WorkbenchContext);
  if (!ctx) {
    throw new Error("useWorkbench() must be called from inside <Workbench>.");
  }
  return ctx;
}

/**
 * Non-throwing variant. Returns `null` when no `<Workbench>` ancestor
 * is mounted. Use from components that may render either inside a
 * workbench (full integration) or standalone (fall back to local UI).
 */
export function useOptionalWorkbench(): WorkbenchContextValue | null {
  return useContext(WorkbenchContext);
}
