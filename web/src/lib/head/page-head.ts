// Centralized head() composition. Every public route should emit
// title/description/canonical/hreflang; most emit OG + JSON-LD too.
// Keeping it all in one helper means the per-route `head()` body is just
// the data (what the page is called, which locales it exists in, what
// JSON-LD schema it uses) - no SEO plumbing.

import { ogImageUrl, type OgCardProps } from "@week0/og";
import { content } from "@week0/content";

const { SITE_NAME } = content.site;
import { buildAlternateLinks } from "./alternates";
import { ogMetaTags } from "./og";
import { reqLocale } from "@week0/i18n/server";
import { currentOrigin } from "./current-origin";

/** Relaxed shape for TanStack head().meta entries. Covers the
 * `{ title }`, `{ name, content }`, and `{ property, content }` forms. */
export type MetaDescriptor = Record<string, string>;

/** Relaxed shape for TanStack head().links entries - rel/href are
 * always present on the useful ones, everything else passes through. */
export type LinkDescriptor = Record<string, string>;

export type ScriptDescriptor = {
  type: "application/ld+json";
  children: string;
};

export type PageHeadReturn = {
  meta: MetaDescriptor[];
  links: LinkDescriptor[];
  scripts: ScriptDescriptor[];
};

export type PageHeadArgs = {
  /** Locale-stripped path, e.g. `/`, `/about`, `/units/<slug>`. */
  path: string;
  /** Locales where this page has a translated version. Empty = no
   * hreflang block (page is single-locale). */
  locales: readonly string[];
  title: string;
  description: string;
  /** Emit `<link rel="canonical">` (default true). */
  canonical?: boolean;
  /** When present, emit the full OG + Twitter tag set and point
   * `og:image` at the rendered card URL. */
  ogCard?: OgCardProps;
  ogImageAlt?: string;
  ogType?: "website" | "article";
  /** One or more JSON-LD graphs. Each becomes one `<script
   * type="application/ld+json">`. */
  jsonld?: object | readonly object[];
  /** Extra `<link>` entries (e.g. the `rel="alternate"
   * type="text/markdown"` link on lesson pages). */
  extraLinks?: readonly LinkDescriptor[];
  /** Extra `<meta>` entries callers want to tack on. */
  extraMeta?: readonly MetaDescriptor[];
};

export function pageHead(args: PageHeadArgs): PageHeadReturn {
  const {
    path,
    locales,
    title,
    description,
    canonical = true,
    ogCard,
    ogImageAlt,
    ogType = "website",
    jsonld,
    extraLinks = [],
    extraMeta = [],
  } = args;

  const locale = reqLocale();
  const origin = currentOrigin();
  const canonicalUrl = `${origin}/${locale}${path === "/" ? "" : path}`;

  const meta: MetaDescriptor[] = [
    { title },
    { name: "description", content: description },
  ];

  if (ogCard) {
    const imageUrl = ogImageUrl(origin, ogCard);
    for (const tag of ogMetaTags({
      title,
      description,
      url: canonicalUrl,
      imageUrl,
      imageAlt: ogImageAlt ?? title,
      type: ogType,
      siteName: SITE_NAME,
      locale,
    })) {
      meta.push({ ...tag });
    }
  }

  for (const m of extraMeta) meta.push(m);

  const links: LinkDescriptor[] = [];
  if (canonical) {
    links.push({ rel: "canonical", href: canonicalUrl });
  }
  for (const alt of buildAlternateLinks({ origin, path, locales })) {
    links.push({ rel: alt.rel, hreflang: alt.hreflang, href: alt.href });
  }
  for (const l of extraLinks) links.push(l);

  const scripts: ScriptDescriptor[] = [];
  if (jsonld) {
    const graphs = Array.isArray(jsonld) ? jsonld : [jsonld];
    for (const g of graphs) {
      scripts.push({
        type: "application/ld+json",
        children: JSON.stringify(g),
      });
    }
  }

  return { meta, links, scripts };
}
