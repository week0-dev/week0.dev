import { createContext, useContext } from "solid-js";

/**
 * Lightweight context exposing layout operations to the shell's toolbar
 * region and the surrounding app chrome (e.g. the project-name dropdown).
 * The `<Workbench>` component's own `WorkbenchContext` is only visible to
 * its descendants, so siblings and ancestors can't reach it directly.
 */
export type LayoutControl = {
  readonly resetLayout: () => void;
  readonly openLayoutPanel: () => void;
};

export const LayoutControlContext = createContext<LayoutControl | null>(null);

export function useOptionalLayoutControl(): LayoutControl | null {
  return useContext(LayoutControlContext);
}
