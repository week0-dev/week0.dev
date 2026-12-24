// Social-card image for a page: `/og/<locale><page path>.png`, so
// `/en/units/foo` maps to `/og/en/units/foo.png`.

import { waitUntil } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/solid-router";
import { kvFor } from "@week0/kv/worker";
import { logger } from "@week0/logging";
import { ogCacheKey } from "@week0/og";
import { isLocal } from "@week0/utils/environment";
import { getEnv } from "~/server/env";
import { ogCardPropsForLocalizedPath } from "~/server/og/card";

const log = logger.child({ scope: "og" });

const handler = async ({
  request,
  params,
}: {
  request: Request;
  params: { _splat?: string };
}) => {
  const card = ogCardPropsForLocalizedPath(params._splat ?? "");
  if (!card) return new Response("Not found", { status: 404 });

  const env = getEnv();
  const key = ogCacheKey(card);
  // The key hashes everything drawn on the card, so it doubles as the ETag.
  const etag = `"${key}"`;
  const headers = new Headers({
    ETag: etag,
    // The card behind a URL changes with the page's content, so caches have
    // to revalidate.
    "Cache-Control": isLocal(env) ? "no-cache" : "public, max-age=3600",
  });
  if (request.headers.get("if-none-match")?.includes(etag)) {
    return new Response(null, { status: 304, headers });
  }

  try {
    let image = await env.R2.get(key);
    if (!image) {
      await env.OG_RENDER_MANAGER.getByName(key).ensure(card);
      image = await env.R2.get(key);
    }
    if (!image) throw new Error(`og: ${key} missing after render`);

    // Read by the weekly purge to decide which cards are stale.
    waitUntil(
      kvFor(env.week0_kv)
        .ogMeta.recordAccess(key)
        .catch((err) => log.warn({ err, key }, "og: recordAccess failed")),
    );

    headers.set("Content-Type", "image/png");
    return new Response(image.body, { status: 200, headers });
  } catch (err) {
    log.error({ err, key }, "og: image request failed");
    return new Response("OG render failed", {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    });
  }
};

export const Route = createFileRoute("/og/{$}.png")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
