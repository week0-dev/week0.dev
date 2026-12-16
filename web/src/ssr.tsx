import {
  createStartHandler,
  defaultStreamHandler,
  RequestHandler,
} from "@tanstack/solid-start/server";
import { createServerEntry } from "@tanstack/solid-start/server-entry";
import { paraglideMiddleware } from "./paraglide/server.js";
import { Register } from "@tanstack/solid-start";
import { cleanupAnonymousUsers } from "./server/cleanup";
import { purgeStaleOgImages } from "./server/og-purge";
import { logger } from "~/lib/logger";

const log = logger.child({ scope: "worker" });

const startHandler = createStartHandler(defaultStreamHandler);

// paraglide strips the locale prefix before TanStack sees the URL (server
// router basepath is "/"). The client router (src/router.tsx) uses
// basepath=`/${getLocale()}` so both sides agree on the matched route tree.
//
// Top-level try/catch: TanStack's route-level errorComponent catches most
// render-time throws, but a loader rejecting synchronously or the
// hydration script itself blowing up can escape. Logging here gives a
// last-chance hook — the client just sees the generic "route match"
// warning, but the Worker gets a structured entry with the URL.
const fetch: RequestHandler<Register> = async (
  request,
  opts,
): Promise<Response> => {
  try {
    return await paraglideMiddleware(request, ({ request: localizedRequest }) =>
      startHandler(localizedRequest, opts),
    );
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
