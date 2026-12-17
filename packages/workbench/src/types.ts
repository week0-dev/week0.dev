import type { JSX } from "solid-js";

export type PanelLayout = SplitNode | StackNode;

export type SplitNode = {
  readonly kind: "split";
  readonly id: string;
  readonly direction: "horizontal" | "vertical";
  readonly children: readonly PanelLayout[];
  readonly sizes: readonly number[];
};

export type StackNode = {
  readonly kind: "stack";
  readonly id: string;
  readonly tabs: readonly string[];
  readonly active: string;
};

export type PanelEntry = {
  /** String or thunk - thunk form lets a tab's label track reactive state
   * (e.g. the editor tab following `store.activeFile()`). Both shapes are
   * read at render time, so either way updates land without a remount. */
  readonly title: string | (() => string);
  readonly content: () => JSX.Element;
  readonly icon?: () => JSX.Element;
  /** Rendered right-aligned in the tab bar of whichever stack currently
   * holds this tab, only while this tab is active. Use for status chrome
   * tied to the tab's content - save indicator for the editor, filter
   * toggles for the output pane, etc. Follows the tab across drags. */
  readonly headerActions?: () => JSX.Element;
};

export type PanelRegistry = Record<string, PanelEntry>;

export type Edge = "top" | "bottom" | "left" | "right";

export type DropZone =
  | { readonly kind: "reorder"; readonly index: number }
  | { readonly kind: "center" }
  | { readonly kind: "edge"; readonly edge: Edge };
