import {
  createStartHandler,
  defaultStreamHandler,
  RequestHandler,
} from "@tanstack/solid-start/server";
import { createServerEntry } from "@tanstack/solid-start/server-entry";
import { siteMiddleware } from "./server/middleware";
import { Register } from "@tanstack/solid-start";
import { cleanupAnonymousUsers } from "./server/cron/cleanup";
import { purgeStaleOgImages } from "./server/cron/og-purge";
import { warmOgForPage } from "./server/og/renderer";
import { logger } from "@week0/logging";

// Durable Object classes must be exported from the Worker entry; the name has
// to match `class_name` and `exports` in wrangler.jsonc.
export { OgRenderManager } from "./server/og/renderer";

const log = logger.child({ scope: "worker" });

const startHandler = createStartHandler(defaultStreamHandler);

// siteMiddleware runs paraglide (locale-prefix strip; client router uses
// basepath=`/${getLocale()}` to match the same route tree) and
// accept-markdown content negotiation before dispatching to the start
// handler. See web/src/server/middleware.ts for the ordered roles.
//
// Top-level try/catch: TanStack's route-level errorComponent catches most
// render-time throws, but a loader rejecting synchronously or the
// hydration script itself blowing up can escape. Logging here gives a
// last-chance hook - the client just sees the generic "route match"
// warning, but the Worker gets a structured entry with the URL.
const fetch: RequestHandler<Register> = async (
  request,
  opts,
): Promise<Response> => {
  try {
    const response = await siteMiddleware(request, (localized) =>
      startHandler(localized, opts),
    );
    warmOgForPage(request, response);
    return response;
  } catch (err) {
    log.error(
      {
        err,
        url: request.url,
        method: request.method,
        referer: request.headers.get("referer") ?? undefined,
      },
      "ssr: unhandled error from start handler",
    );
    throw err;
  }
};

const entry = createServerEntry({ fetch });

export default {
  ...entry,
  scheduled(event: ScheduledController, _env: unknown, ctx: ExecutionContext) {
    log.info({ cron: event.cron }, "scheduled: tick");
    ctx.waitUntil(
      cleanupAnonymousUsers().catch((err) => {
        log.error({ err }, "scheduled: anon cleanup failed");
      }),
    );
    // Weekly OG garbage collection. In prod this shares the Sunday
    // 03:00 slot with anon cleanup; in dev/preview it also runs
    // alongside the frequent anon cron since both crons go through
    // this handler.
    if (event.cron === "0 3 * * SUN") {
      ctx.waitUntil(
        purgeStaleOgImages().catch((err) => {
          log.error({ err }, "scheduled: og-purge failed");
        }),
      );
    }
  },
};
