/**
 * @license MIT
 * SVG artwork from Ant Design Icons - https://github.com/ant-design/ant-design-icons
 * Vendored via solid-icons - https://github.com/x64Bits/solid-icons
 *
 * Copyright (c) Ant Design contributors
 */
import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

export function DatabaseIcon(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase
      viewBox="0 0 1024 1024"
      {...props}
      innerHTML={
        '<path d="M832 64H192c-17.7 0-32 14.3-32 32v832c0 17.7 14.3 32 32 32h640c17.7 0 32-14.3 32-32V96c0-17.7-14.3-32-32-32zm-600 72h560v208H232V136zm560 480H232V408h560v208zm0 272H232V680h560v208zM304 240a40 40 0 1 0 80 0 40 40 0 1 0-80 0zm0 272a40 40 0 1 0 80 0 40 40 0 1 0-80 0zm0 272a40 40 0 1 0 80 0 40 40 0 1 0-80 0z"/>'
      }
    />
  );
}
