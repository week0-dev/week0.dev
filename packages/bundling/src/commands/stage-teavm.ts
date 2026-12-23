// Fetch the teavm-javac artifacts for a given sha from R2 and stage
// them into the teavm-compiler package's dist, where the web app's
// /api/bundles/teavm route sources them from (for local dev's miniflare
// seed). Used by CI's stage step.
//
// Also pulls the Corretto-derived compile-classlib fragment (keyed to
// a JDK sha - passed via `--jdk-sha` / `JDK_SHA` / KV preview) and
// merges it into compile-classlib-teavm.bin so the single staged file
// transparently covers both TeaVM's trimmed classlib and the
// Scanner-grade Corretto stubs. We must gunzip both members,
// concatenate the raw TLV, and re-gzip as a single member - Node +
// browser DecompressionStream reject multi-member gzip
// (ERR_TRAILING_JUNK_AFTER_STREAM_END), and TeaVM's internal reader
// stops at the first member. Single-member output keeps everyone happy.
//
// Sha resolution for teavm itself is via
// `resolveShaFromArgvEnvOrKv` - `--sha`, `TEAVM_SHA`, or the preview
// channel. Same for the companion JDK sha.
import {
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { join } from "node:path";
import {
  compileClasslibKey,
  COMPILE_CLASSLIB_FILENAME,
  R2_BUCKET,
  TEAVM_FILES,
  teavmKey,
} from "../catalog.ts";
import { teavmStageDir } from "../paths.ts";
import { awsFromEnvOrDevVars, fetchObject } from "../r2.ts";
import { resolveShaFromArgvEnvOrKv } from "../channel-resolve.ts";
import { writeStagedManifestEntry } from "../staged-manifest.ts";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "bundling:stage-teavm" });

type StageResult =
  | { name: string; key: string; ok: true; bytes: number }
  | { name: string; key: string; ok: false; error: string };

export async function stageTeavm(): Promise<void> {
  const teavmSha = await resolveShaFromArgvEnvOrKv("teavm", "TEAVM_SHA");
  const dist = teavmStageDir();
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });

  const aws = awsFromEnvOrDevVars();
  log.info(`Staging teavm sha "${teavmSha}" from ${R2_BUCKET}`);

  const results: StageResult[] = await Promise.all(
    TEAVM_FILES.map(async ({ name }): Promise<StageResult> => {
      const key = teavmKey(teavmSha, name);
      try {
        const bytes = await fetchObject({ aws, bucket: R2_BUCKET, key });
        writeFileSync(join(dist, name), bytes);
        return { name, key, ok: true, bytes: bytes.length };
      } catch (err) {
        return { name, key, ok: false, error: (err as Error).message };
      }
    }),
  );

  let failed = false;
  for (const r of results) {
    if (r.ok) {
      log.info(`  ${r.name}  (${r.bytes} bytes)`);
    } else {
      failed = true;
      log.error(`  ${r.name}  FAILED  ${r.error}  r2://${R2_BUCKET}/${r.key}`);
    }
  }

  if (failed) {
    throw new Error(
      "stage-teavm: some artifacts missing from R2. Run `publish-teavm` first.",
    );
  }
  log.info(`Staged ${results.length} teavm artifacts into ${dist}`);

  // Merge the Corretto compile-classlib fragment. Needs the JDK sha
  // (the fragment lives under `jdk/<jdkSha>/classlib.bin.gz`).
  // SKIP_CORRETTO_APPEND=1 leaves the staged teavm blob untouched -
  // used by the local `stage-classlib` flow when iterating on the
  // stripper, so a stale R2 Corretto blob doesn't contaminate the
  // local merge.
  if (process.env.SKIP_CORRETTO_APPEND === "1") {
    log.info(
      "  SKIP_CORRETTO_APPEND=1 → leaving compile-classlib-teavm.bin as raw teavm blob",
    );
    writeStagedManifestEntry({ teavm: teavmSha });
    return;
  }

  let jdkSha: string | undefined;
  try {
    jdkSha = await resolveShaFromArgvEnvOrKv("jdk", "JDK_SHA");
  } catch (err) {
    log.warn(
      `  Corretto append skipped - can't resolve JDK sha (${(err as Error).message}).`,
    );
  }

  if (jdkSha) {
    const correttoKey = compileClasslibKey(jdkSha);
    const teavmBlobPath = join(dist, "compile-classlib-teavm.bin.gz");
    try {
      const correttoBytes = await fetchObject({
        aws,
        bucket: R2_BUCKET,
        key: correttoKey,
      });
      const teavmTlv = gunzipSync(readFileSync(teavmBlobPath));
      const correttoTlv = gunzipSync(correttoBytes);
      const combined = Buffer.concat([teavmTlv, correttoTlv]);
      const regzipped = gzipSync(combined, { level: 9 });
      writeFileSync(teavmBlobPath, regzipped);
      const finalSize = statSync(teavmBlobPath).size;
      log.info(
        `  ${COMPILE_CLASSLIB_FILENAME} merged (teavm ${teavmTlv.length}B TLV + corretto ${correttoTlv.length}B TLV → ${combined.length}B TLV → ${finalSize}B gzipped)`,
      );
    } catch (err) {
      log.warn(
        `  ${COMPILE_CLASSLIB_FILENAME} not available at r2://${R2_BUCKET}/${correttoKey} - Scanner + related Corretto classes will fail to compile.\n    ${(err as Error).message}\n    (Run \`upload-compile-classlib\` to bootstrap.)`,
      );
    }
  }

  writeStagedManifestEntry({ teavm: teavmSha });
}
