// Build + upload the Corretto-derived compile-classlib fragment to R2
// under `jdk/<jdkSha>/classlib.bin.gz`. Downstream `stage-teavm`
// fetches this and concatenates it onto the teavm-provided
// compile-classlib-teavm.bin.
//
// Assumes `build-jdk` has already run - it extracts
// `work/jdk/current/extracted/jmods/java.base.jmod` and also writes
// `dist/jdk/current/bundle.tar.gz`, which we use to compute the shared
// JDK sha the bundle.tar.gz lives under.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  COMPILE_CLASSLIB_FILENAME,
  compileClasslibKey,
  R2_BUCKET,
} from "../catalog.ts";
import { pkgRoot } from "../paths.ts";
import { awsFromEnvOrDevVars, putIfMissing } from "../r2.ts";
import { buildClasslib } from "./build-classlib.ts";
import { readBuiltBundleSha } from "./upload-runtime.ts";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "bundling:upload-compile-classlib" });

export async function uploadCompileClasslib(): Promise<void> {
  const jdkSha = readBuiltBundleSha("jdk");
  const outPath = join(
    pkgRoot(),
    "dist",
    "jdk",
    "current",
    COMPILE_CLASSLIB_FILENAME,
  );

  if (!existsSync(outPath)) {
    const jmodPath = join(
      pkgRoot(),
      "work",
      "jdk",
      "current",
      "extracted",
      "jmods",
      "java.base.jmod",
    );
    if (!existsSync(jmodPath)) {
      throw new Error(
        `upload-compile-classlib: ${jmodPath} missing - run \`build-jdk\` first to extract Corretto.`,
      );
    }
    log.info(`Building Corretto classlib fragment for JDK sha ${jdkSha}`);
    await buildClasslib({
      archivePath: jmodPath,
      outPath,
      entryPrefix: "classes/",
    });
  }

  const bytes = new Uint8Array(readFileSync(outPath));
  const key = compileClasslibKey(jdkSha);
  const aws = awsFromEnvOrDevVars();
  const result = await putIfMissing({
    aws,
    bucket: R2_BUCKET,
    key,
    bytes,
    contentType: "application/octet-stream",
  });
  log.info(
    `  ${COMPILE_CLASSLIB_FILENAME}  ${result.uploaded ? "PUT" : "SKIP"}  (${bytes.length} bytes) → r2://${R2_BUCKET}/${key}`,
  );
}
