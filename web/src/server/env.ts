import { env } from "cloudflare:workers";
import type { Environment } from "@week0/utils/environment";
import type { OgRenderManager } from "./og/renderer";

export type Bindings = {
  DB: D1Database;
  R2: R2Bucket;
  OG_RENDER_MANAGER: DurableObjectNamespace<OgRenderManager>;
  ASSETS: Fetcher;
  /** Shared KV namespace. Access goes through `kvFor(env.week0_kv)`
   *  from `@week0/kv/worker` - don't touch `week0_kv` directly. */
  week0_kv: KVNamespace;
  /** Which bundle channel this Worker serves. Set in wrangler.jsonc:
   *  dev/preview → "preview", production → "prod". */
  BUNDLE_CHANNEL?: "preview" | "prod";
  BETTER_AUTH_SECRET: string;
  DEPLOYMENT_URL: string;
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  ADMIN_GITHUB_USER_ID?: string;
  ENVIRONMENT?: Environment;
  R2_ACCOUNT_ID: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  /** Cloudflare API token used by the admin dev panel (`/dev/bundles`)
   *  to read real preview/prod KV state via REST. Optional in dev; add
   *  to `web/.dev.vars` to populate the Preview / Prod columns.
   *  Deployed envs supply it via `wrangler secret put`. */
  CLOUDFLARE_API_TOKEN?: string;
  /** Mirrors `triggers.crons` in wrangler.jsonc. Read by the settings
   *  deletion-date computation so the UI shows the next cron run. */
  ANON_CLEANUP_CRON?: string;
};

export function getEnv(): Bindings {
  return env as unknown as Bindings;
}
