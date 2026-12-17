// Sha resolution for stage-* commands. Not used by local
// `bundle-local` (which relies on in-tree builds or HTTP fetches
// against preview.week0.dev). This helper is the CI path: argv →
// env → KV REST lookup.

import {
  bundleChannelKey,
  type BundleKind,
  type Channel,
} from "@week0/kv/keys";
import { kvRestFromEnv } from "@week0/kv/rest";

function parseArgvSha(): string | undefined {
  const argv = process.argv;
  const flagIdx = argv.indexOf("--sha");
  if (flagIdx >= 0 && argv[flagIdx + 1]) return argv[flagIdx + 1];
  const eq = argv.find((a) => a.startsWith("--sha="));
  if (eq) return eq.slice("--sha=".length);
  return undefined;
}

/** Resolve a bundle sha from (in order):
 *  - `--sha <value>` or `--sha=<value>` on argv
 *  - `envVar` in env (per-kind, e.g. `RISTRETTO_SHA`)
 *  - KV preview channel via REST (requires API creds).
 *
 *  The `channel` arg defaults to "preview" - CI's stage paths always
 *  stage the preview channel; promote-prod handles prod separately.
 */
export async function resolveShaFromArgvEnvOrKv(
  kind: BundleKind,
  envVar: string,
  channel: Channel = "preview",
): Promise<string> {
  const fromArgv = parseArgvSha();
  if (fromArgv) return fromArgv;
  const fromEnv = process.env[envVar];
  if (fromEnv) return fromEnv;
  const kv = kvRestFromEnv();
  const key = bundleChannelKey(channel, kind);
  const sha = await kv.get(key);
  if (!sha) {
    throw new Error(
      `channel-resolve: ${key} is unset. Pass --sha <value>, set ${envVar}, or publish ${kind} first.`,
    );
  }
  return sha;
}
