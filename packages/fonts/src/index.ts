/// <reference path="./asset-queries.d.ts" />
// Font URL catalog. Consumers decide how to load (preload link, Satori
// fetch, etc.).

// WOFF → base64 data URL, usable from Workers/Node/browser without
// origin plumbing. Fed to Satori as ArrayBuffer-after-fetch in og.
import plexRegularUrl from "@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff?week0-binary";
import plexSemiBoldUrl from "@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff?week0-binary";
import plexBoldUrl from "@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Bold.woff?week0-binary";
import plexItalicUrl from "@ibm/plex-sans/fonts/complete/woff/IBMPlexSans-Italic.woff?week0-binary";
import firaRegularUrl from "@fontsource/fira-code/files/fira-code-latin-400-normal.woff?week0-binary";
import firaMediumUrl from "@fontsource/fira-code/files/fira-code-latin-500-normal.woff?week0-binary";
import firaBoldUrl from "@fontsource/fira-code/files/fira-code-latin-700-normal.woff?week0-binary";

// WOFF2 → emitted-asset URL, for <link rel="preload" as="font">.
import plexSans400Woff2 from "@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Regular-Latin1.woff2?url";
import plexSans600Woff2 from "@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-SemiBold-Latin1.woff2?url";

type FontSpec = {
  name: string;
  url: string;
  weight: 400 | 500 | 600 | 700;
  style: "normal" | "italic";
};

export const satoriFonts: readonly FontSpec[] = [
  { name: "IBM Plex Sans", url: plexRegularUrl, weight: 400, style: "normal" },
  { name: "IBM Plex Sans", url: plexSemiBoldUrl, weight: 600, style: "normal" },
  { name: "IBM Plex Sans", url: plexBoldUrl, weight: 700, style: "normal" },
  { name: "IBM Plex Sans", url: plexItalicUrl, weight: 400, style: "italic" },
  { name: "Fira Code", url: firaRegularUrl, weight: 400, style: "normal" },
  { name: "Fira Code", url: firaMediumUrl, weight: 500, style: "normal" },
  { name: "Fira Code", url: firaBoldUrl, weight: 700, style: "normal" },
];

export const plexSans400 = plexSans400Woff2;
export const plexSans600 = plexSans600Woff2;
