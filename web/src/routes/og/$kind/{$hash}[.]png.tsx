import { createFileRoute } from "@tanstack/solid-router";
import { kvFor } from "@week0/kv/worker";
import { getEnv } from "~/server/env";

const handler = async ({
  params,
}: {
  params: { kind: string; hash: string };
}) => {
  // Mirrors the layout @week0/og emits: `og/<kind>/<hash>.png`.
  const cacheKey = `og/${params.kind}/${params.hash}.png`;
  const env = getEnv();

  const obj = await env.R2.get(cacheKey);
  if (!obj) {
    // Content-addressed misses mean "not generated yet, not stale".
    // Loaders populate on first SSR; a miss here is a stale share link
    // or a deploy race. 404 keeps the hot path pure.
    return new Response("Not found", { status: 404 });
  }

  // Record last-access so the weekly cron can decide what to purge.
  // Awaited (~10 ms) because TanStack Start route handlers don't
  // surface `ctx.waitUntil` — kept short enough that the user-visible
  // delay next to R2.get is a wash.
  await kvFor(env.week0_kv).ogMeta.recordAccess(cacheKey);

  const headers = new Headers();
  headers.set("Content-Type", "image/png");
  // Content-addressed URL → immutable, cache forever on CDN + client.
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  const etag = obj.httpEtag;
  if (etag) headers.set("ETag", etag);
  return new Response(obj.body, { status: 200, headers });
};

export const Route = createFileRoute("/og/$kind/{$hash}.png")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
