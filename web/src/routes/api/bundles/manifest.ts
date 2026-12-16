// JSON manifest of current per-kind shas for the active channel.
// Two consumers:
//   - The web worker code path that can't read sessionStorage boots
//     by fetching this endpoint.
//   - The admin page may query to show current channels.
//
// Response is cached one minute — long enough that cold worker boots
// in the same minute share the read, short enough that `promote-prod`
// propagates within a minute.
//
// The channel comes from `env.BUNDLE_CHANNEL` (set in wrangler.jsonc —
// dev/preview = "preview", production = "prod").

import { createFileRoute } from "@tanstack/solid-router";
import { kvFor } from "@week0/kv/worker";
import type { Channel } from "@week0/kv/keys";
import { getEnv } from "~/server/env";

const handler = async () => {
  const env = getEnv();
  const channel = (env.BUNDLE_CHANNEL ?? "preview") as Channel;
  const manifest = await kvFor(env.week0_kv).bundles.getManifest(channel);
  return new Response(JSON.stringify(manifest), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=60",
    },
  });
};

export const Route = createFileRoute("/api/bundles/manifest")({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
