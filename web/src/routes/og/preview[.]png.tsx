// Dev-only path-parameterized OG preview.
//
// Public meta tags use the content-addressed `/og/<kind>/<hash>.png`
// route (stable URLs so social crawlers can cache). This route is just
// for the dev inspector: pass `?path=/en/units/foo/bar/baz`, get back
// the PNG that URL's OG card would resolve to.

import { createFileRoute } from "@tanstack/solid-router";
import { SITE_DESCRIPTION } from "@week0/content";
import { ogCacheKey, type OgCardProps } from "@week0/og";
import { getContentIndex } from "~/lib/content";
import { baseLocale } from "~/paraglide/runtime";
import { getEnv } from "~/server/env";

function stripLocale(path: string): string {
  const m = path.match(/^\/(?:en|pirate)(\/|$)/);
  return m ? path.slice(m[0].length - 1) || "/" : path;
}

function propsForPath(path: string): OgCardProps | undefined {
  const clean = stripLocale(path.startsWith("/") ? path : "/" + path);
  if (clean === "/" || clean === "") {
    return { kind: "home", description: SITE_DESCRIPTION };
  }
  const lessonMatch = clean.match(/^\/units\/([^/]+)\/([^/]+)\/([^/]+)\/?$/);
  const unitMatch = clean.match(/^\/units\/([^/]+)\/?$/);
  const index = getContentIndex(baseLocale);
  if (lessonMatch) {
    const [, unitSlug, chapterSlug, lessonSlug] = lessonMatch;
    const unit = index.units.find((u) => u.slug === unitSlug);
    const chapter = unit?.chapters.find((c) => c.slug === chapterSlug);
    const lesson = chapter?.lessons.find((l) => l.slug === lessonSlug);
    if (!unit || !chapter || !lesson) return undefined;
    return {
      kind: "lesson",
      title: lesson.title,
      description:
        lesson.conceptSummary?.trim() ||
        chapter.description ||
        SITE_DESCRIPTION,
      unitSlug: unit.slug,
      chapterSlug: chapter.slug,
      unitTitle: unit.title,
      chapterTitle: chapter.title,
    };
  }
  if (unitMatch) {
    const [, unitSlug] = unitMatch;
    const unit = index.units.find((u) => u.slug === unitSlug);
    if (!unit) return undefined;
    return {
      kind: "unit",
      title: unit.title,
      description: unit.textDescription,
      lessonCount: unit.totals.lessonCount,
    };
  }
  return undefined;
}

async function renderPng(props: OgCardProps): Promise<Uint8Array> {
  // `/* @vite-ignore */` prevents Vite's client-side module graph scan
  // from following this import. Without it, the client build hits
  // `@week0/og/render` → rasterize → `.wasm` and crashes with "ESM
  // integration proposal for Wasm not supported". The import only ever
  // runs server-side (route handler), so client-side analysis is pure
  // overhead anyway.
  const { renderLessonCard, renderUnitCard, renderHomeCard } = await import(
    /* @vite-ignore */ "@week0/og/render"
  );
  switch (props.kind) {
    case "lesson":
      return renderLessonCard(props);
    case "unit":
      return renderUnitCard(props);
    case "home":
      return renderHomeCard(props);
  }
}

const handler = async ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  const path = url.searchParams.get("path") ?? "/";
  const props = propsForPath(path);
  if (!props) {
    return new Response(`No OG card defined for ${path}`, {
      status: 404,
      headers: { "Content-Type": "text/plain" },
    });
  }
  try {
    const env = getEnv();
    const key = ogCacheKey(props);
    const existing = await env.R2.get(key);
    const bytes = existing
      ? new Uint8Array(await existing.arrayBuffer())
      : await (async () => {
          const png = await renderPng(props);
          await env.R2.put(key, png, {
            httpMetadata: { contentType: "image/png" },
          });
          return png;
        })();
    return new Response(bytes as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        // No caching — dev tool, always freshly fetched so repeated
        // generations show the latest render.
        "Cache-Control": "no-store, must-revalidate",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(`OG render failed: ${message}`, {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
};

export const Route = createFileRoute("/og/preview.png")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
