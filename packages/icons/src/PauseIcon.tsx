/**
 * @license MIT
 * SVG artwork from Ant Design Icons - https://github.com/ant-design/ant-design-icons
 * Vendored via solid-icons - https://github.com/x64Bits/solid-icons
 *
 * Copyright (c) Ant Design contributors
 */
import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

export function PauseIcon(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase
      viewBox="0 0 1024 1024"
      {...props}
      innerHTML={
        '<path d="M304 176h80v672h-80zm408 0h-64c-4.4 0-8 3.6-8 8v656c0 4.4 3.6 8 8 8h64c4.4 0 8-3.6 8-8V184c0-4.4-3.6-8-8-8z"/>'
      }
    />
  );
}
