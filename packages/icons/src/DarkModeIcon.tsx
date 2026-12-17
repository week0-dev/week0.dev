/**
 * @license Apache-2.0
 * SVG artwork from Material Design Icons - https://github.com/google/material-design-icons
 * Vendored via solid-icons - https://github.com/x64Bits/solid-icons
 *
 * Copyright 2014 Google LLC. Licensed under the Apache License, Version 2.0.
 */
import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

export function DarkModeIcon(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase
      viewBox="0 0 24 24"
      {...props}
      innerHTML={
        '<path d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.403 5.403 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z"/>'
      }
    />
  );
}
