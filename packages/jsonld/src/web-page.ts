import type { WebPage, WithContext } from "schema-dts";

/** Generic `WebPage` JSON-LD for marketing/policy routes without a more
 * specialized schema type (e.g. `/discord`, `/placement`, `/playground`,
 * `/privacy-policy`, `/terms-of-service`, `/ai-transparency`). Hooks into
 * the site's WebSite via `isPartOf` so the graph stays stitched together. */
export function webPageJsonLd(args: {
  origin: string;
  locale: string;
  path: string;
  name: string;
  description: string;
}): WithContext<WebPage> {
  const { origin, locale, path, name, description } = args;
  const url = `${origin}/${locale}${path === "/" ? "" : path}`;
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#page`,
    name,
    description,
    url,
    inLanguage: locale,
    isPartOf: { "@id": `${origin}#website` },
  };
}
