// Client-safe OG helpers.
//
// Anything here can run in the browser bundle — just sync URL
// derivation and meta-tag shape builders. The actual Satori / resvg /
// font pipeline is server-only and lives in `~/server/og.ts`, which
// imports `@week0/og/render`. Keep those two worlds separate: importing
// from `@week0/og/render` anywhere a client route might reach it pulls
// the full wasm + font bundle into the browser build.

import { ogCacheKey, type OgCardProps } from "@week0/og";

/** Pure sync URL derivation. Safe to call from `head()` and from the
 * `/dev/open-graph` preview page. */
export function ogUrlFor(props: OgCardProps): string {
  return "/" + ogCacheKey(props);
}

// --- head() helpers ------------------------------------------------------

export type OgHeadMeta =
  | { readonly property: string; readonly content: string }
  | { readonly name: string; readonly content: string };

/** Build the full set of Open Graph + Twitter Card meta tags for a
 * page. Shape is what TanStack Start's `head().meta[]` expects. */
export function ogMetaTags(input: {
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  imageAlt: string;
  type: "website" | "article";
  siteName: string;
  locale: string;
}): readonly OgHeadMeta[] {
  const {
    title,
    description,
    url,
    imageUrl,
    imageAlt,
    type,
    siteName,
    locale,
  } = input;
  return [
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:type", content: type },
    { property: "og:image", content: imageUrl },
    { property: "og:image:alt", content: imageAlt },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:site_name", content: siteName },
    { property: "og:locale", content: locale },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: imageUrl },
  ];
}
