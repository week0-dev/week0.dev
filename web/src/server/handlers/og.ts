// Server-only OG glue. Imports `@week0/og/render` which pulls in
// Satori, resvg wasm, and the font bundle - never let a client route
// reach any of this directly.

import { createServerFn } from "@tanstack/solid-start";
import { ogCacheKey, type OgCardProps } from "@week0/og";
import { getEnv } from "../env";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "og" });

type OgEnv = { readonly R2: R2Bucket };

async function render(props: OgCardProps): Promise<Uint8Array> {
  // Dynamic import so Vite's client-side module graph never sees the
  // Satori/resvg wasm chain. A top-level static import here would get
  // pre-transformed by Vite's wasm handler ("ESM integration proposal
  // for Wasm not supported") even though createServerFn tree-shakes
  // the handler body from the client stub.
  const { renderLessonCard, renderUnitCard, renderHomeCard } =
    await import("@week0/og/render");
  switch (props.kind) {
    case "lesson":
      return renderLessonCard(props);
    case "unit":
      return renderUnitCard(props);
    case "home":
      return renderHomeCard(props);
  }
}

/** Generate + cache the image if not already in R2. First visit pays
 *  the Satori render cost (~200–500 ms); subsequent visits are cheap
 *  R2 head calls. */
async function ensureOg(props: OgCardProps, env: OgEnv): Promise<string> {
  const key = ogCacheKey(props);
  const existing = await env.R2.head(key);
  if (existing) return "/" + key;
  const png = await render(props);
  await env.R2.put(key, png, {
    httpMetadata: { contentType: "image/png" },
  });
  return "/" + key;
}

/** Ensure the OG image for `props` exists in R2; return its URL.
 *  Never throws - a Satori or R2 failure resolves to
 *  `{url: undefined, error: <message>}` so lesson pages don't 500 but
 *  dev tooling can still surface what went wrong. Pino's default
 *  serializer flattens bare Error objects to `{}`, so we extract
 *  message + stack explicitly. */
export const ensureOgServerFn = createServerFn({ method: "POST" })
  .validator((data: OgCardProps) => data)
  .handler(async ({ data }): Promise<{ url?: string; error?: string }> => {
    try {
      const url = await ensureOg(data, getEnv());
      return { url };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const stack = err instanceof Error ? err.stack : undefined;
      log.warn(
        { err: { message, stack }, kind: data.kind },
        "og: ensure failed",
      );
      return { error: message };
    }
  });
