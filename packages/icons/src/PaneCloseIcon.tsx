/**
 * @license MIT
 * SVG artwork from VS Code icons (Codicon) — https://github.com/microsoft/vscode-codicons
 * Vendored via react-icons' `vs` set. Arrow swapped for an X here.
 */
import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

/** "Hide the replay panel" — the same layout box with an X on top. */
export function PaneCloseIcon(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase
      viewBox="0 0 16 16"
      {...props}
      innerHTML={
        '<path fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" d="m6.5 4 3 3m0-3-3 3"/><path fill-rule="evenodd" d="M12.5 1A2.5 2.5 0 0 1 15 3.5v9a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 1 12.5v-9A2.5 2.5 0 0 1 3.5 1h9Zm-9 1A1.5 1.5 0 0 0 2 3.5V10h12V3.5A1.5 1.5 0 0 0 12.5 2h-9Z" clip-rule="evenodd"/>'
      }
    />
  );
}
