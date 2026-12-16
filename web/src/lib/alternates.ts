// hreflang `<link rel="alternate">` descriptors for per-page emission
// via `head().links`. Same data model the sitemap emits as `xhtml:link`
// entries — kept here so lesson/unit routes don't reinvent the URL
// shape or x-default rule.

import { baseLocale } from "~/paraglide/runtime";

export type AlternateLink = {
  readonly rel: "alternate";
  readonly hreflang: string;
  readonly href: string;
};

/** Build `<link rel="alternate" hreflang="…">` descriptors for a given
 * page path across the locales it's actually translated into. Always
 * emits an `x-default` entry pointing at the base locale. */
export function buildAlternateLinks(args: {
  origin: string;
  path: string;
  locales: readonly string[];
}): readonly AlternateLink[] {
  const { origin, path, locales } = args;
  const suffix = path === "/" ? "" : path;
  const base: AlternateLink[] = locales.map((locale) => ({
    rel: "alternate",
    hreflang: locale,
    href: `${origin}/${locale}${suffix}`,
  }));
  base.push({
    rel: "alternate",
    hreflang: "x-default",
    href: `${origin}/${baseLocale}${suffix}`,
  });
  return base;
}
