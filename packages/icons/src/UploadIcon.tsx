/**
 * @license MIT
 * SVG artwork from Ant Design Icons — https://github.com/ant-design/ant-design-icons
 * Vendored via solid-icons — https://github.com/x64Bits/solid-icons
 *
 * Copyright (c) Ant Design contributors
 */
import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

export function UploadIcon(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase
      viewBox="0 0 1024 1024"
      {...props}
      innerHTML={
        '<path d="M400 317.7h73.9V656c0 4.4 3.6 8 8 8h60c4.4 0 8-3.6 8-8V317.7H624c6.7 0 10.4-7.7 6.3-12.9L518.3 163a8 8 0 0 0-12.6 0l-112 141.7c-4.1 5.3-.4 13 6.3 13zM878 626h-60c-4.4 0-8 3.6-8 8v154H214V634c0-4.4-3.6-8-8-8h-60c-4.4 0-8 3.6-8 8v198c0 17.7 14.3 32 32 32h684c17.7 0 32-14.3 32-32V634c0-4.4-3.6-8-8-8z"/>'
      }
    />
  );
}
