// Fetch ristretto artifacts for a given sha from R2 into
// `packages/webassembly/runtime/dist/` + update
// `web/.cache/bundles/staged-manifest.json`. Used by CI to stage a
// Vite build against the preview-channel sha.
//
// Sha resolution order:
//   1. Argv: `stage-ristretto --sha <sha>`
//   2. Env: `RISTRETTO_SHA=<sha>`
//   3. Preview channel via `@week0/kv/rest` (requires API creds).
//
// For local dev, use `scripts/bundle-local.ts` instead - it reads
// shas from already-built local artifacts and seeds miniflare,
// zero cloud calls.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BUNDLE_ROOT_PREFIX, R2_BUCKET, ristrettoKey } from "../catalog.ts";
import { runtimeDistDir } from "../paths.ts";
import { awsFromEnvOrDevVars, fetchObject, listObjects } from "../r2.ts";
import { resolveShaFromArgvEnvOrKv } from "../channel-resolve.ts";
import { writeStagedManifestEntry } from "../staged-manifest.ts";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "bundling:stage-ristretto" });

export async function stageRistretto(): Promise<void> {
  const sha = await resolveShaFromArgvEnvOrKv("ristretto", "RISTRETTO_SHA");
  const dist = runtimeDistDir();
  mkdirSync(dist, { recursive: true });

  const aws = awsFromEnvOrDevVars();
  const prefix = `${BUNDLE_ROOT_PREFIX}/ristretto/${sha}/`;
  log.info(`Staging ristretto sha "${sha}" from ${R2_BUCKET}`);

  const objects = await listObjects({ aws, bucket: R2_BUCKET, prefix });
  if (objects.length === 0) {
    throw new Error(
      `stage-ristretto: no objects at r2://${R2_BUCKET}/${prefix} - publish-ristretto hasn't landed this sha.`,
    );
  }

  await Promise.all(
    objects.map(async ({ key }) => {
      const name = key.slice(prefix.length);
      if (!name || name.includes("/")) return;
      const bytes = await fetchObject({ aws, bucket: R2_BUCKET, key });
      writeFileSync(join(dist, name), bytes);
      // Exercise the content-addressed-key helper so a signature drift
      // on `ristrettoKey` doesn't silently desync CI vs. prod.
      void ristrettoKey(sha, name);
      log.info(`  ${name}  (${bytes.length} bytes)`);
    }),
  );

  log.info(`Staged ${objects.length} ristretto artifacts into ${dist}`);
  writeStagedManifestEntry({ ristretto: sha });
}
