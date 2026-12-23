// hreflang `<link rel="alternate">` descriptors for per-page emission
// via `head().links`. Same data model the sitemap emits as `xhtml:link`
// entries - kept here so lesson/unit routes don't reinvent the URL
// shape or x-default rule.

import { BASE_LOCALE as baseLocale } from "@week0/i18n";

export type AlternateLink = {
  readonly rel: "alternate";
  readonly hreflang: string;
  readonly href: string;
};

/** Build `<link rel="alternate" hreflang="…">` descriptors for a given
 * page path across the locales it's actually translated into. Emits an
 * `x-default` entry pointing at `baseLocale` when it's available, else
 * the first provided locale. If `locales` is empty, nothing is emitted
 * (including no `x-default`) - Google ignores an `x-default` that
 * resolves to a 404. */
export function buildAlternateLinks(args: {
  origin: string;
  path: string;
  locales: readonly string[];
}): readonly AlternateLink[] {
  const { origin, path, locales } = args;
  if (locales.length === 0) return [];
  const suffix = path === "/" ? "" : path;
  const defaultLocale = locales.includes(baseLocale) ? baseLocale : locales[0]!;
  const base: AlternateLink[] = locales.map((locale) => ({
    rel: "alternate",
    hreflang: locale,
    href: `${origin}/${locale}${suffix}`,
  }));
  base.push({
    rel: "alternate",
    hreflang: "x-default",
    href: `${origin}/${defaultLocale}${suffix}`,
  });
  return base;
}
