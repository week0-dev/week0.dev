// Fetch model artifacts for a given sha from R2 into
// `packages/models/generated/` + update
// `web/.cache/bundles/staged-manifest.json`. Used by CI to stage a
// Vite build (and any model-consuming e2e tests) against the
// preview-channel sha.
//
// Sha resolution order:
//   1. Argv: `stage-models --sha <sha>`
//   2. Env: `MODELS_SHA=<sha>`
//   3. Preview channel via `@week0/kv/rest`.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BUNDLE_ROOT_PREFIX, R2_BUCKET, modelsKey } from "../catalog.ts";
import { modelsGeneratedDir } from "../paths.ts";
import { awsFromEnvOrDevVars, fetchObject, listObjects } from "../r2.ts";
import { resolveShaFromArgvEnvOrKv } from "../channel-resolve.ts";
import { writeStagedManifestEntry } from "../staged-manifest.ts";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "bundling:stage-models" });

export async function stageModels(): Promise<void> {
  const sha = await resolveShaFromArgvEnvOrKv("models", "MODELS_SHA");
  const dist = modelsGeneratedDir();
  mkdirSync(dist, { recursive: true });

  const aws = awsFromEnvOrDevVars();
  const prefix = `${BUNDLE_ROOT_PREFIX}/models/${sha}/`;
  log.info(`Staging models sha "${sha}" from ${R2_BUCKET}`);

  const objects = await listObjects({ aws, bucket: R2_BUCKET, prefix });
  if (objects.length === 0) {
    throw new Error(
      `stage-models: no objects at r2://${R2_BUCKET}/${prefix} - publish-models hasn't landed this sha.`,
    );
  }

  await Promise.all(
    objects.map(async ({ key }) => {
      const name = key.slice(prefix.length);
      if (!name || name.includes("/")) return;
      const bytes = await fetchObject({ aws, bucket: R2_BUCKET, key });
      writeFileSync(join(dist, name), bytes);
      // Exercise the content-addressed key helper so a signature
      // drift on `modelsKey` doesn't silently desync CI vs. prod.
      void modelsKey(sha, name);
      log.info(`  ${name}  (${bytes.length} bytes)`);
    }),
  );

  log.info(`Staged ${objects.length} model artifacts into ${dist}`);
  writeStagedManifestEntry({ models: sha });
}
