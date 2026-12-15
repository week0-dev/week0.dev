/**
 * @license MIT
 * SVG artwork from VS Code icons (Codicon) — https://github.com/microsoft/vscode-codicons
 * Vendored via react-icons' `vs` set.
 */
import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

/** "Dock the replay panel" — a layout box with a down arrow on top. */
export function PaneOpenIcon(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase
      viewBox="0 0 16 16"
      {...props}
      innerHTML={
        '<path d="M8.001 3a.5.5 0 0 1 .5.5v3.793l.645-.646a.5.5 0 0 1 .708.708l-1.5 1.5a.5.5 0 0 1-.708 0l.002-.001-1.5-1.5a.5.5 0 1 1 .706-.707l.647.646V3.5a.5.5 0 0 1 .5-.5Z"/><path fill-rule="evenodd" d="M12.5 1A2.5 2.5 0 0 1 15 3.5v9a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 1 12.5v-9A2.5 2.5 0 0 1 3.5 1h9Zm-9 1A1.5 1.5 0 0 0 2 3.5V10h12V3.5A1.5 1.5 0 0 0 12.5 2h-9Z" clip-rule="evenodd"/>'
      }
    />
  );
}
