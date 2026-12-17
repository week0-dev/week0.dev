import { Workbench, type WorkbenchProps } from "./Workbench";

/**
 * Workbench for embedding inside a larger layout. The caller MUST
 * give the enclosing element a definite width/height (fixed px,
 * `100vw`, `h-screen minus toolbar`, etc.). This wrapper enforces
 * the safety trio at the embed boundary so content inside can't
 * bubble up through a width-chain that degrades to content-based
 * sizing above.
 *
 * For a full-page shell, use `<FullWidthWorkbench>` instead - it
 * pegs to the viewport for you.
 */
export function EmbeddedWorkbench(props: WorkbenchProps) {
  return (
    <div class="relative h-full w-full min-h-0 min-w-0 overflow-hidden">
      <Workbench {...props} />
    </div>
  );
}
