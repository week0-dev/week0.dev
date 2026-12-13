/**
 * @license Apache-2.0
 * SVG artwork from Material Design Icons — https://github.com/google/material-design-icons
 * Vendored via solid-icons — https://github.com/x64Bits/solid-icons
 *
 * Copyright 2014 Google LLC. Licensed under the Apache License, Version 2.0.
 */
import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

export function MoreVerticalIcon(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase
      viewBox="0 0 24 24"
      {...props}
      innerHTML={
        '<path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>'
      }
    />
  );
}
