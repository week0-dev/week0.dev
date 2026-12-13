// Fetch the pinned teavm-javac artifacts from R2 and stage them into the
// teavm-compiler package's dist, where the web app's /api/bundles/teavm
// route sources them from (for local dev's miniflare seed). Needed by
// both local dev and any CI job that runs the vite build / dev server.
//
// Also pulls the Corretto-derived compile-classlib fragment (when it's
// been uploaded) and merges it into compile-classlib-teavm.bin so the
// single staged file transparently covers both TeaVM's trimmed
// classlib and the Scanner-grade Corretto stubs. We must gunzip both
// members, concatenate the raw TLV, and re-gzip as a single member —
// Node + browser DecompressionStream reject multi-member gzip
// (ERR_TRAILING_JUNK_AFTER_STREAM_END), and TeaVM's internal reader
// stops at the first member. Single-member output keeps everyone happy.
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
  TEAVM_PIN,
  teavmKey,
} from "../catalog.ts";
import { teavmStageDir } from "../paths.ts";
import { awsFromEnvOrDevVars, fetchObject } from "../r2.ts";

type StageResult =
  | { name: string; key: string; ok: true; bytes: number }
  | { name: string; key: string; ok: false; error: string };

export async function stageTeavm(): Promise<void> {
  const dist = teavmStageDir();
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });

  const aws = awsFromEnvOrDevVars();
  console.log(`Staging teavm pin "${TEAVM_PIN}" from ${R2_BUCKET}`);

  const results: StageResult[] = await Promise.all(
    TEAVM_FILES.map(async ({ name }): Promise<StageResult> => {
      const key = teavmKey(name);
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
      console.log(`  ${r.name}  (${r.bytes} bytes)`);
    } else {
      failed = true;
      console.error(
        `  ${r.name}  FAILED  ${r.error}  r2://${R2_BUCKET}/${r.key}`,
      );
    }
  }

  if (failed) {
    throw new Error(
      "stage-teavm: some artifacts missing from R2. Run `mirror-teavm` first.",
    );
  }
  console.log(`Staged ${results.length} teavm artifacts into ${dist}`);

  // Emit pin.js + pin.d.ts alongside the artifacts so the web app can
  // import the pin via `@week0/teavm-compiler/pin.js` without pulling
  // @week0/bundling (Node-only) into the Worker bundle.
  writeFileSync(
    join(dist, "pin.js"),
    `export const TEAVM_PIN = ${JSON.stringify(TEAVM_PIN)};\n`,
  );
  writeFileSync(
    join(dist, "pin.d.ts"),
    `export declare const TEAVM_PIN: string;\n`,
  );

  // Merge the Corretto compile-classlib fragment into
  // compile-classlib-teavm.bin if it's been uploaded. Missing in R2 is
  // a warning, not a failure — the pipeline still works without
  // Scanner support, and the first bundles.yml run bootstraps it.
  //
  // We gunzip both blobs, concatenate the raw TLV bytes, and re-gzip
  // as a single-member stream. Multi-member gzip is spec-legal but
  // both DecompressionStream and TeaVM's internal reader reject it
  // (ERR_TRAILING_JUNK_AFTER_STREAM_END / silent stop at first
  // member), so plain file append does not work here.
  //
  // SKIP_CORRETTO_APPEND=1 leaves the staged teavm blob untouched —
  // used by `stage-classlib-local` when iterating on the stripper, so
  // a stale R2 Corretto blob doesn't contaminate the local merge.
  if (process.env.SKIP_CORRETTO_APPEND === "1") {
    console.log(
      "  SKIP_CORRETTO_APPEND=1 → leaving compile-classlib-teavm.bin as raw teavm blob",
    );
    return;
  }
  const correttoKey = compileClasslibKey();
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
    console.log(
      `  ${COMPILE_CLASSLIB_FILENAME} merged (teavm ${teavmTlv.length}B TLV + corretto ${correttoTlv.length}B TLV → ${combined.length}B TLV → ${finalSize}B gzipped)`,
    );
  } catch (err) {
    console.warn(
      `  ${COMPILE_CLASSLIB_FILENAME} not available at r2://${R2_BUCKET}/${correttoKey} — Scanner + related Corretto classes will fail to compile.\n    ${(err as Error).message}\n    (Run \`upload-compile-classlib\` to bootstrap.)`,
    );
  }
}
