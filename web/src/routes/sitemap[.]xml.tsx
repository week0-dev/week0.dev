import { createFileRoute } from "@tanstack/solid-router";
import { content } from "@week0/content";
import { BASE_LOCALE as baseLocale, LOCALES as locales } from "@week0/i18n";
import { buildAlternateLinks } from "~/lib/head/alternates";
import { BUILD_TIME_ISO, CONTENT_LASTMOD } from "~/lastmod.generated";

// Pages whose text comes through Paraglide messages - these have full
// coverage in every locale `web/messages/<locale>.json` ships. They
// render in every locale of `locales` unconditionally. New marketing
// pages belong here; routes behind a locale-gated content tree
// (lessons, units) use their own `locales` field instead.
const PARAGLIDE_PAGES: readonly string[] = [
  "/",
  "/about",
  "/ai-transparency",
  "/discord",
  "/placement",
  "/faq",
  "/privacy-policy",
  "/terms-of-service",
  "/playground",
  "/playground/java",
  "/playground/simulate",
];

function xmlEscape(value: string): string {
  return value.replace(/[<>&'"]/g, (ch) => {
    switch (ch) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      case "'":
        return "&apos;";
      case '"':
        return "&quot;";
      default:
        return ch;
    }
  });
}

function url(origin: string, locale: string, path: string): string {
  return `${origin}/${locale}${path === "/" ? "" : path}`;
}

/** Emit one `<url>` entry per available locale, each listing the full
 * alternate set. Pages with no available locales produce nothing. */
function emitPage(
  origin: string,
  path: string,
  available: readonly string[],
  lastmod: string,
): string[] {
  if (available.length === 0) return [];
  const alternates = buildAlternateLinks({ origin, path, locales: available });
  const alternatesBlock = alternates
    .map(
      (alt) =>
        `    <xhtml:link rel="${alt.rel}" hreflang="${alt.hreflang}" href="${xmlEscape(alt.href)}"/>`,
    )
    .join("\n");
  const lines: string[] = [];
  for (const l of available) {
    lines.push(`  <url>`);
    lines.push(`    <loc>${xmlEscape(url(origin, l, path))}</loc>`);
    lines.push(`    <lastmod>${lastmod}</lastmod>`);
    lines.push(alternatesBlock);
    lines.push(`  </url>`);
  }
  return lines;
}

function buildSitemapXml(origin: string): string {
  // Index lives in memory (eager glob) and its content doesn't vary by
  // locale structurally - pick the base locale so we iterate once.
  const index = content.index.get(baseLocale);
  const out: string[] = [];
  out.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  out.push(
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">`,
  );

  for (const path of PARAGLIDE_PAGES) {
    for (const line of emitPage(origin, path, locales, BUILD_TIME_ISO))
      out.push(line);
  }

  for (const unit of index.units) {
    const unitAvailable = unit.locales.filter((l) =>
      (locales as readonly string[]).includes(l),
    );
    const unitLastmod = CONTENT_LASTMOD[`units/${unit.slug}`] ?? BUILD_TIME_ISO;
    for (const line of emitPage(
      origin,
      `/units/${unit.slug}`,
      unitAvailable,
      unitLastmod,
    ))
      out.push(line);
    for (const chapter of unit.chapters) {
      for (const lesson of chapter.lessons) {
        const lessonAvailable = lesson.locales.filter((l) =>
          (locales as readonly string[]).includes(l),
        );
        const lessonKey = `units/${unit.slug}/${chapter.slug}/${lesson.slug}`;
        const lessonLastmod = CONTENT_LASTMOD[lessonKey] ?? BUILD_TIME_ISO;
        for (const line of emitPage(
          origin,
          `/units/${unit.slug}/${chapter.slug}/${lesson.slug}`,
          lessonAvailable,
          lessonLastmod,
        ))
          out.push(line);
      }
    }
  }

  out.push(`</urlset>`);
  return out.join("\n");
}

const handler = async ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  const body = buildSitemapXml(url.origin);
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
};

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
