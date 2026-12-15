/**
 * @license MIT
 * SVG artwork from Ant Design Icons — https://github.com/ant-design/ant-design-icons
 * Vendored via solid-icons — https://github.com/x64Bits/solid-icons
 *
 * Copyright (c) Ant Design contributors
 */
import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

export function LayoutIcon(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase
      viewBox="0 0 1024 1024"
      {...props}
      innerHTML={
        '<path d="M880 112H144c-17.7 0-32 14.3-32 32v736c0 17.7 14.3 32 32 32h736c17.7 0 32-14.3 32-32V144c0-17.7-14.3-32-32-32zm-696 72h136v656H184V184zm656 656H384V384h456v456zM384 320V184h456v136H384z"/>'
      }
    />
  );
}
