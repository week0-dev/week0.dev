// Merge the Corretto-derived compile classlib fragment into the
// teavm-provided compile-classlib-teavm.bin and overwrite the staged
// copy in packages/webassembly/teavm-compiler/dist/.
//
// Both inputs are gzipped TeaVM TLV blobs. Multi-member gzip is spec-
// legal (RFC 1952 §2.2) but DecompressionStream and TeaVM's internal
// reader both reject it (ERR_TRAILING_JUNK_AFTER_STREAM_END / silent
// stop at the first member), so we gunzip both, concat the raw TLV
// bytes, and re-gzip as a single-member stream.
//
// Input A: `packages/webassembly/teavm-compiler/dist/compile-classlib-teavm.bin.gz`
//          (staged by `stage-teavm`)
// Input B: `packages/bundling/dist/jdk/current/classlib.bin.gz`
//          (produced by `build-classlib-jdk`)
// Output : overwrites Input A with gzip(gunzip(A) ++ gunzip(B)).
//
// Rerunning `stage-teavm` restores the raw TeaVM blob; the sequence is
// `stage-teavm` → `build-jdk` → `build-classlib-jdk` → `stage-classlib`.

import { readFileSync, statSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { join } from "node:path";
import { pkgRoot, teavmStageDir } from "../paths.ts";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "bundling:stage-classlib" });

export async function stageClasslib(): Promise<void> {
  const teavmBlobPath = join(teavmStageDir(), "compile-classlib-teavm.bin.gz");
  const correttoBlobPath = join(
    pkgRoot(),
    "dist",
    "jdk",
    "current",
    "classlib.bin.gz",
  );

  const teavmTlv = gunzipSync(readFileSync(teavmBlobPath));
  const correttoTlv = gunzipSync(readFileSync(correttoBlobPath));

  log.info(
    `  teavm compile classlib TLV:    ${(teavmTlv.length / 1024).toFixed(0)} KB`,
  );
  log.info(
    `  corretto classlib stubs TLV:   ${(correttoTlv.length / 1024).toFixed(0)} KB`,
  );

  const combined = Buffer.concat([teavmTlv, correttoTlv]);
  const regzipped = gzipSync(combined, { level: 9 });
  writeFileSync(teavmBlobPath, regzipped);

  const finalSize = statSync(teavmBlobPath).size;
  log.info(
    `  combined (overwrote):          ${(finalSize / 1024).toFixed(0)} KB gzipped → ${teavmBlobPath}`,
  );
}
