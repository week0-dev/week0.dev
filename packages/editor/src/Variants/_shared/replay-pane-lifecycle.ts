import { createEffect, on, type Accessor } from "solid-js";
import {
  findStackById,
  findStackContainingTab,
  focusTab,
  normalizeLayout,
  removeTab,
  splitStackWithTab,
  type PanelLayout,
} from "@week0/workbench";
import type { ReplayController } from "@week0/replay";

export type ReplayPaneLifecycleHandle = {
  /** True when the replay pane's tab is currently in the persisted
   *  layout. Variants pass this to `ReplayControls` so the toggle
   *  button can show the right icon. */
  isOpen: () => boolean;
  /** Split the pane into the layout (no-op if already present). Used
   *  by the auto-open-on-first-play effect and by the toolbar toggle. */
  open: () => void;
  /** Remove the pane from the layout. Playback keeps running - the
   *  audio stays useful even when the editor surface is hidden.
   *  Subsequent plays do *not* auto-reopen; once the student has
   *  opened the pane once, toggling is their own choice. */
  close: () => void;
  /** Convenience for the toolbar toggle button. */
  toggle: () => void;
};

export type ReplayPaneLifecycleOptions = {
  controller: Accessor<ReplayController | undefined>;
  hasRecording: Accessor<boolean>;
  layout: Accessor<PanelLayout>;
  setLayout: (next: PanelLayout) => void;
  /** Tab id the variant has registered for the replay pane. */
  tabId: string;
  /** Stack id to split off when the tab doesn't exist yet. */
  targetStackId: string;
  /** Direction of the split when inserting the tab. */
  splitDirection: "left" | "right" | "top" | "bottom";
  /** When true (default), bring the pane to focus on play even if the
   *  tab was already present in another position of the layout. */
  autoFocus?: Accessor<boolean>;
};

/**
 * Sync a replay-pane tab in a Workbench layout to the replay controller.
 * The pane auto-opens exactly once per recording - on the first `playing`
 * transition. After that, whether the pane is visible is strictly the
 * student's choice: subsequent play clicks respect the current open/close
 * state, and the toolbar's toggle button (returned via `open`/`close`/
 * `toggle`) is how the student changes it.
 *
 * Three concurrent pieces:
 *
 * 1. Auto-open-on-first-play - `on(controller.state().kind, …)`. The
 *    first time the state transitions into `"playing"`, we split the
 *    pane in if it isn't present. A local `hasAutoOpened` flag then
 *    suppresses future auto-opens so manual closes stick.
 *
 * 2. Cleanup - `on(hasRecording, …)`. When the lesson's recording
 *    unsets, strip any lingering tab. When it sets (re)bound, reset the
 *    auto-open flag so the next recording's first play opens the pane.
 *
 * 3. Imperative handle - `open` / `close` / `toggle` / `isOpen`. Variants
 *    wire `toggle` to the ReplayControls button.
 */
export function createReplayPaneLifecycle(
  opts: ReplayPaneLifecycleOptions,
): ReplayPaneLifecycleHandle {
  let hasAutoOpened = false;

  // `findStackContainingTab` returns `StackNode | null`, so compare
  // against `null`, not `undefined` - `null !== undefined` is always
  // true and would pin `isOpen` to true forever.
  const isOpen = () =>
    findStackContainingTab(opts.layout(), opts.tabId) !== null;

  const open = () => {
    const current = opts.layout();
    const owning = findStackContainingTab(current, opts.tabId);
    if (owning) {
      const shouldFocus = opts.autoFocus?.() ?? true;
      if (shouldFocus && owning.active !== opts.tabId) {
        opts.setLayout(focusTab(current, opts.tabId));
      }
      return;
    }
    const target = findStackById(current, opts.targetStackId);
    if (!target) return;
    const next = splitStackWithTab(
      current,
      target.id,
      opts.tabId,
      opts.splitDirection,
    );
    if (next !== current) opts.setLayout(normalizeLayout(next));
  };

  const close = () => {
    const current = opts.layout();
    const owning = findStackContainingTab(current, opts.tabId);
    if (!owning) return;
    // Playback intentionally keeps running - closing the pane hides
    // the editor surface but the audio is still useful background.
    opts.setLayout(normalizeLayout(removeTab(current, owning.id, opts.tabId)));
  };

  const toggle = () => (isOpen() ? close() : open());

  createEffect(
    on(
      () => opts.controller()?.state().kind,
      (kind) => {
        if (kind !== "playing") return;
        if (hasAutoOpened) return;
        hasAutoOpened = true;
        open();
      },
    ),
  );

  createEffect(
    on(
      () => opts.hasRecording(),
      (hasRec) => {
        if (hasRec) {
          // New recording bound - let its first play auto-open.
          hasAutoOpened = false;
          return;
        }
        const current = opts.layout();
        const owning = findStackContainingTab(current, opts.tabId);
        if (!owning) return;
        opts.setLayout(
          normalizeLayout(removeTab(current, owning.id, opts.tabId)),
        );
      },
    ),
  );

  return { isOpen, open, close, toggle };
}
