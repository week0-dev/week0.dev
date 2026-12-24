/// <reference lib="webworker" />

// Vite-plugin-pwa injectManifest SW. Workbox owns strategies, routing, and
// expiration; the only hand-rolled piece is a plugin that posts to a
// BroadcastChannel so the OfflineModal and the index-page badges can
// reflect cache fills in real time.
//
// Wave 5 added two new routes that terminate in IDB (via `@week0/offline`)
// instead of a Workbox cache:
//   - `/api/bundles/<kind>/<sha>/<file>` - reads through
//     `offline.bundles.getBundleFile()`. The old Workbox `bundles`
//     CacheFirst rule is gone; bundle bytes live in exactly one place
//     now.
//   - Lesson-body script chunks - a point lookup against
//     `offline.lessonBodies.findByUrl()`; misses fall through to the
//     existing `StaleWhileRevalidate` route.

import { precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import {
  CacheFirst,
  NetworkFirst,
  StaleWhileRevalidate,
} from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import type { WorkboxPlugin } from "workbox-core/types";
import { bundles, lessonBodies } from "@week0/offline";
import type { BundleKind } from "@week0/kv/keys";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

export const PROGRESS_CHANNEL = "offline-progress";

// Tiny structured logger. Full pino doesn't belong inside the SW
// (no `global`, no bundling savings) - prefix + console.log is enough
// for Application → Service Workers in DevTools.
function swLog(level: "debug" | "info" | "warn", msg: string, data?: object) {
  // eslint-disable-next-line no-console
  console[level === "warn" ? "warn" : "log"](
    `[sw] ${msg}`,
    data ? JSON.stringify(data) : "",
  );
}

const broadcast: WorkboxPlugin = {
  cacheDidUpdate: async ({ request, cacheName }) => {
    swLog("debug", "cached", { url: request.url, cache: cacheName });
    try {
      const bc = new BroadcastChannel(PROGRESS_CHANNEL);
      bc.postMessage({ type: "CACHED", url: request.url, cache: cacheName });
      bc.close();
    } catch {
      /* intentionally silent */
    }
  },
};

// 1. Tiny precache: just static icons / manifest / robots. Everything
//    else streams in through the runtime routes below so first visit
//    stays lean.
precacheAndRoute(self.__WB_MANIFEST ?? []);

// 2. `/api/bundles/<kind>/<sha>/<file>` - IDB-first. Registered before
//    the lesson-chunk + SWR routes so Workbox never matches a bundle
//    URL with another strategy.
//
//    `getBundleFile()` checks IDB; on miss it fetches from the network
//    (that fetch bypasses this SW handler for its own request - standard
//    behavior, no loop) and writes the row through.
const BUNDLE_URL_RE = /^\/api\/bundles\/([^/]+)\/([a-f0-9]{8,64})\/(.+)$/;
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin && BUNDLE_URL_RE.test(url.pathname),
  async ({ request }) => {
    try {
      const pathname = new URL(request.url).pathname;
      const m = BUNDLE_URL_RE.exec(pathname);
      if (!m) {
        return fetch(request);
      }
      const kind = decodeURIComponent(m[1]!) as BundleKind;
      const sha = m[2]!;
      const file = decodeURIComponent(m[3]!);
      const { bytes, mime } = await bundles.getBundleFile(kind, sha, file);
      return new Response(bytes as Uint8Array<ArrayBuffer>, {
        headers: {
          "content-type": mime,
          // Sha-content-addressed URL → immutable response.
          "cache-control": "public, max-age=31536000, immutable",
        },
      });
    } catch (err) {
      swLog("warn", "bundles: fetch failed", { err: String(err) });
      return fetch(request);
    }
  },
);

// 3. Lesson-body script chunks - IDB point-lookup first, falls through
//    to the SWR route below if the URL isn't in `url_index`.
registerRoute(
  ({ url, request }) =>
    url.origin === self.location.origin && request.destination === "script",
  async ({ event, request }) => {
    try {
      const hit = await lessonBodies.findByUrl(request.url);
      if (hit) {
        return new Response(hit.bytes as Uint8Array<ArrayBuffer>, {
          headers: {
            "content-type": hit.mime,
            "cache-control": "public, max-age=31536000, immutable",
          },
        });
      }
    } catch (err) {
      swLog("warn", "lesson-bodies: findByUrl failed", { err: String(err) });
      // fall through
    }
    // Fall through to SWR for non-lesson scripts (Monaco, compiler
    // adapter, prism, themes - everything the lazy content glob and
    // Monaco's lazy loader pull in as the user navigates).
    return new StaleWhileRevalidate({
      cacheName: "lesson-assets",
      plugins: [broadcast],
    }).handle({ event, request });
  },
);

// 4. Same-origin CSS (lesson chunks and shared styles). Scripts were
//    handled above through the lesson-body IDB-first route.
registerRoute(
  ({ url, request }) =>
    url.origin === self.location.origin && request.destination === "style",
  new StaleWhileRevalidate({
    cacheName: "lesson-assets",
    plugins: [broadcast],
  }),
);

// 5. wasm: ristretto compiler + anything else binary we emit.
registerRoute(
  ({ url }) => /\.wasm(?:\?|$)/.test(url.pathname),
  new CacheFirst({
    cacheName: "wasm",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 90,
      }),
      broadcast,
    ],
  }),
);

// 6. Images: lesson figures, PWA icons.
registerRoute(
  ({ request }) => request.destination === "image",
  new CacheFirst({
    cacheName: "images",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 500,
        maxAgeSeconds: 60 * 60 * 24 * 30,
      }),
      broadcast,
    ],
  }),
);

// 7. Fonts.
registerRoute(
  ({ request }) => request.destination === "font",
  new CacheFirst({
    cacheName: "fonts",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      broadcast,
    ],
  }),
);

// 8. Navigation (HTML). NetworkFirst because the app SSRs session data -
//    we want fresh output when online. Offline falls back to whatever
//    was cached from a prior visit, so a previously-visited lesson still
//    loads its route JSON HTML shell.
registerRoute(
  ({ request }) => request.mode === "navigate",
  new NetworkFirst({
    cacheName: "pages",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 100,
        maxAgeSeconds: 60 * 60 * 24 * 30,
      }),
      broadcast,
    ],
  }),
);

self.addEventListener("install", () => {
  swLog("info", "install");
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  swLog("info", "activate");
  event.waitUntil(self.clients.claim());
});
