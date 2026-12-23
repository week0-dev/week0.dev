// Copy the preview channel's per-kind shas to the prod channel.
// Human-driven for now (run after manual QA on preview.week0.dev);
// `pnpm tsx packages/bundling/bin/cli.ts promote-prod` is the entry.
//
// Optional arg filters to a single kind:
//   promote-prod ristretto
//
// Without an arg every kind present in preview is promoted. Missing
// kinds are skipped (no error) so an incomplete preview can still
// promote whatever exists.

import {
  BUNDLE_KINDS,
  bundleChannelKey,
  type BundleKind,
} from "@week0/kv/keys";
import { kvRestFromEnv } from "@week0/kv/rest";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "bundling:promote-prod" });

function parseKindArg(): BundleKind | undefined {
  const argv = process.argv.slice(3); // skip `node`, cli.ts, subcommand
  const kind = argv[0];
  if (!kind) return undefined;
  if (!BUNDLE_KINDS.includes(kind as BundleKind)) {
    throw new Error(
      `promote-prod: unknown kind "${kind}". Valid: ${BUNDLE_KINDS.join(", ")}`,
    );
  }
  return kind as BundleKind;
}

export async function promoteProd(): Promise<void> {
  const filter = parseKindArg();
  const kv = kvRestFromEnv();
  const kinds = filter ? [filter] : BUNDLE_KINDS;

  for (const kind of kinds) {
    const previewKey = bundleChannelKey("preview", kind);
    const prodKey = bundleChannelKey("prod", kind);
    const sha = await kv.get(previewKey);
    if (!sha) {
      log.info(`  ${kind}  SKIP  (${previewKey} is unset)`);
      continue;
    }
    const existing = await kv.get(prodKey);
    if (existing === sha) {
      log.info(`  ${kind}  SKIP  (${prodKey} already = ${sha})`);
      continue;
    }
    await kv.put(prodKey, sha);
    log.info(`  ${kind}  PROMOTE  ${existing ?? "(unset)"} → ${sha}`);
  }
}
