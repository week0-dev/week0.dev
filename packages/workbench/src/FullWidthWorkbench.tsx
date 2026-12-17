import { Workbench, type WorkbenchProps } from "./Workbench";

/**
 * Workbench pegged to the viewport. Wraps `<Workbench>` in a
 * `h-screen w-screen overflow-hidden` container so the whole layout
 * is bounded by `100vw`/`100vh` - a definite ancestor for every
 * percentage inside. Use this for full-page lesson shells.
 *
 * For embedded use (modals, admin panels, etc.) reach for
 * `<EmbeddedWorkbench>` instead, which trusts the caller to provide
 * a definite-sized parent.
 */
export function FullWidthWorkbench(props: WorkbenchProps) {
  return (
    <div class="relative h-screen w-screen overflow-hidden">
      <Workbench {...props} />
    </div>
  );
}
