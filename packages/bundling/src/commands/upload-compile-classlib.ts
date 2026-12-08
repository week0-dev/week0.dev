// Build + upload the Corretto-derived compile-classlib fragment to R2.
// Downstream `stage-teavm` fetches this and concatenates onto the
// teavm-provided compile-classlib-teavm.bin.
//
// Assumes `build-jdk` has already extracted
// work/jdk/<pin>/extracted/jmods/java.base.jmod locally; this is the
// same prerequisite `build-classlib-jdk` has. `ci` runs build-jdk
// first, so composite calls are fine.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  COMPILE_CLASSLIB_FILENAME,
  compileClasslibKey,
  JDK_PIN,
  R2_BUCKET,
} from "../catalog.ts";
import { pkgRoot } from "../paths.ts";
import { awsFromEnvOrDevVars, putIfMissing } from "../r2.ts";
import { buildClasslib } from "./build-classlib.ts";

export async function uploadCompileClasslib(): Promise<void> {
  const outPath = join(
    pkgRoot(),
    "dist",
    "jdk",
    JDK_PIN,
    COMPILE_CLASSLIB_FILENAME,
  );

  if (!existsSync(outPath)) {
    const jmodPath = join(
      pkgRoot(),
      "work",
      "jdk",
      JDK_PIN,
      "extracted",
      "jmods",
      "java.base.jmod",
    );
    if (!existsSync(jmodPath)) {
      throw new Error(
        `upload-compile-classlib: ${jmodPath} missing — run \`build-jdk\` first to extract Corretto.`,
      );
    }
    console.log(`Building Corretto classlib fragment for JDK pin "${JDK_PIN}"`);
    await buildClasslib({
      archivePath: jmodPath,
      outPath,
      entryPrefix: "classes/",
    });
  }

  const bytes = new Uint8Array(readFileSync(outPath));
  const key = compileClasslibKey();
  const aws = awsFromEnvOrDevVars();
  const result = await putIfMissing({
    aws,
    bucket: R2_BUCKET,
    key,
    bytes,
    contentType: "application/octet-stream",
  });
  console.log(
    `  ${COMPILE_CLASSLIB_FILENAME}  ${result.uploaded ? "PUT" : "SKIP"}  (${bytes.length} bytes) → r2://${R2_BUCKET}/${key}`,
  );
}
