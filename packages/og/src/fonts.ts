/// <reference path="./asset-queries.d.ts" />
// Fonts for Satori rendering.
//
// Font assets come in as base64 data URLs via the `?week0-binary` Vite
// loader (defined in web/vite-plugins/binary-inline.ts). Data URLs
// are fetchable identically from the browser, Node, and Cloudflare
// Workers — no `/@fs/` path shenanigans and no origin dependency.

import plexRegularUrl from "@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?week0-binary";
import plexSemiBoldUrl from "@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?week0-binary";
import plexBoldUrl from "@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Bold.woff?week0-binary";
import plexItalicUrl from "@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Italic.woff?week0-binary";
import firaRegularUrl from "@fontsource/fira-code/files/fira-code-latin-400-normal.woff?week0-binary";

export type FontData = {
  readonly name: string;
  readonly data: ArrayBuffer;
  readonly weight: 400 | 500 | 600 | 700;
  readonly style: "normal" | "italic";
};

type FontSpec = {
  name: string;
  url: string;
  weight: 400 | 500 | 600 | 700;
  style: "normal" | "italic";
};

const SPECS: readonly FontSpec[] = [
  { name: "IBM Plex Sans", url: plexRegularUrl, weight: 400, style: "normal" },
  { name: "IBM Plex Sans", url: plexSemiBoldUrl, weight: 600, style: "normal" },
  { name: "IBM Plex Sans", url: plexBoldUrl, weight: 700, style: "normal" },
  { name: "IBM Plex Sans", url: plexItalicUrl, weight: 400, style: "italic" },
  { name: "Fira Code", url: firaRegularUrl, weight: 400, style: "normal" },
];

let fontsPromise: Promise<readonly FontData[]> | undefined;

/** Load every font exactly once per isolate. Throws loud if any fetch
 * fails or returns an empty buffer — silent empty buffers was the root
 * cause of the 404 bug. */
export function loadOgFonts(): Promise<readonly FontData[]> {
  if (!fontsPromise) {
    fontsPromise = Promise.all(
      SPECS.map(async (spec) => {
        const res = await fetch(spec.url);
        if (!res.ok) {
          throw new Error(
            `og: failed to fetch font ${spec.name} ${spec.weight} ${spec.style}: HTTP ${res.status}`,
          );
        }
        const data = await res.arrayBuffer();
        if (data.byteLength === 0) {
          throw new Error(
            `og: font ${spec.name} ${spec.weight} ${spec.style} loaded with 0 bytes`,
          );
        }
        return {
          name: spec.name,
          data,
          weight: spec.weight,
          style: spec.style,
        };
      }),
    );
  }
  return fontsPromise;
}
