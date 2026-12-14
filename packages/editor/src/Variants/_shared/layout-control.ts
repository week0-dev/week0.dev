import { createContext, useContext } from "solid-js";

/**
 * Lightweight context exposing a layout-reset callback to the shell's
 * toolbar region. The `<Workbench>` component's own `WorkbenchContext`
 * is only visible to its descendants, so toolbar components (which
 * render as siblings of the workbench inside `CodeWorkbenchShell`)
 * can't reach it. This mirrors just the reset operation.
 */
export type LayoutControl = {
  readonly resetLayout: () => void;
};

export const LayoutControlContext = createContext<LayoutControl | null>(null);

export function useOptionalLayoutControl(): LayoutControl | null {
  return useContext(LayoutControlContext);
}
