/**
 * @license MIT
 * SVG artwork from Ant Design Icons - https://github.com/ant-design/ant-design-icons
 * Vendored via solid-icons - https://github.com/x64Bits/solid-icons
 *
 * Copyright (c) Ant Design contributors
 */
import type { JSX } from "solid-js";
import { IconBase } from "./IconBase";

export function SitemapIcon(
  props: JSX.SvgSVGAttributes<SVGSVGElement> & { size?: number | string },
): JSX.Element {
  return (
    <IconBase
      viewBox="0 0 1024 1024"
      {...props}
      innerHTML={
        '<path d="M908 640H804V488c0-4.4-3.6-8-8-8H548v-96h108c8.8 0 16-7.2 16-16V80c0-8.8-7.2-16-16-16H368c-8.8 0-16 7.2-16 16v288c0 8.8 7.2 16 16 16h108v96H228c-4.4 0-8 3.6-8 8v152H116c-8.8 0-16 7.2-16 16v288c0 8.8 7.2 16 16 16h288c8.8 0 16-7.2 16-16V656c0-8.8-7.2-16-16-16H292v-88h440v88H620c-8.8 0-16 7.2-16 16v288c0 8.8 7.2 16 16 16h288c8.8 0 16-7.2 16-16V656c0-8.8-7.2-16-16-16zm-564 76v168H176V716h168zm84-408V140h168v168H428zm420 576H680V716h168v168z"/>'
      }
    />
  );
}
