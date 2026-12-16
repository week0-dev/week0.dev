// Fetch every ristretto artifact for the pinned RUNTIME_PIN from R2
// and write them into `packages/webassembly/runtime/dist/`. Lists the
// R2 prefix so jco dep bumps that added new files don't need a stage
// edit. Mirrors stage-teavm.ts minus the Corretto merge.
//
// Unlike stage-teavm, this command does NOT emit `pin.js`. Consumers
// import RUNTIME_PIN directly from `@week0/bundling/pins`; no runtime
// dist/ stub is needed.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { R2_BUCKET, RUNTIME_PIN, runtimeKey } from "../catalog.ts";
import { runtimeDistDir } from "../paths.ts";
import { awsFromEnvOrDevVars, fetchObject, listObjects } from "../r2.ts";

export async function stageRistretto(): Promise<void> {
  if (RUNTIME_PIN === "runtime-UNSET") {
    throw new Error(
      "stage-ristretto: RUNTIME_PIN is still the placeholder. Nothing to fetch.",
    );
  }

  const dist = runtimeDistDir();
  mkdirSync(dist, { recursive: true });

  const aws = awsFromEnvOrDevVars();
  const prefix = runtimeKey("").replace(/\/$/, "/");
  console.log(`Staging ristretto pin "${RUNTIME_PIN}" from ${R2_BUCKET}`);

  const objects = await listObjects({ aws, bucket: R2_BUCKET, prefix });
  if (objects.length === 0) {
    throw new Error(
      `stage-ristretto: no objects at r2://${R2_BUCKET}/${prefix} — run \`publish-ristretto\` first.`,
    );
  }

  await Promise.all(
    objects.map(async ({ key }) => {
      const name = key.slice(prefix.length);
      if (!name || name.includes("/")) {
        // Guard against nested keys (shouldn't happen under our flat
        // layout, but ListObjectsV2 with a prefix doesn't itself
        // forbid them).
        return;
      }
      const bytes = await fetchObject({ aws, bucket: R2_BUCKET, key });
      writeFileSync(join(dist, name), bytes);
      console.log(`  ${name}  (${bytes.length} bytes)`);
    }),
  );

  console.log(`Staged ${objects.length} ristretto artifacts into ${dist}`);
}
