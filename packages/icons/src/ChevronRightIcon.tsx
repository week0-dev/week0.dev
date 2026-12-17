/**
 * @license Apache-2.0
 * SVG artwork from Material Design Icons - https://github.com/google/material-design-icons
 * Vendored via solid-icons - https://github.com/x64Bits/solid-icons
 *
 * Copyright 2014 Google LLC. Licensed under the Apache License, Version 2.0.
 */
import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

export function ChevronRightIcon(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase
      viewBox="0 0 24 24"
      {...props}
      innerHTML={
        '<path d="M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6-6-6z"/>'
      }
    />
  );
}
