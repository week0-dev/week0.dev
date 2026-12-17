// Per-bundle build + upload composites invoked by the bundles.yml
// matrix. One entrypoint per bundle keeps each matrix shard's step
// list identical (checkout → setup toolchains → pnpm install →
// publish-$BUNDLE), and the CI yaml doesn't need to know which Node
// subcommands chain together for a given bundle.

import { buildJdk } from "./build-jdk.ts";
import { buildModels } from "./build-models.ts";
import { buildPracticeField } from "./build-practice-field.ts";
import { buildRistretto } from "./build-ristretto.ts";
import { buildTeavm } from "./build-teavm.ts";
import { buildWpilib } from "./build-wpilib.ts";
import { uploadCompileClasslib } from "./upload-compile-classlib.ts";
import { uploadModels } from "./upload-models.ts";
import { uploadRistretto } from "./upload-ristretto.ts";
import { uploadRuntime } from "./upload-runtime.ts";
import { uploadTeavm } from "./upload-teavm.ts";

export async function publishTeavm(): Promise<void> {
  await buildTeavm();
  await uploadTeavm();
}

export async function publishJdk(): Promise<void> {
  await buildJdk();
  // Corretto classlib fragment is derived from the extracted jmods -
  // same build inputs, so it ships in the jdk shard rather than a
  // dedicated one. upload-compile-classlib reads the JDK sha from
  // the built `bundle.tar.gz` so both land under the same key prefix.
  await uploadCompileClasslib();
  await uploadRuntime({ kind: "jdk" });
}

export async function publishWpilib(): Promise<void> {
  await buildWpilib();
  await uploadRuntime({ kind: "wpilib" });
}

export async function publishPracticeField(): Promise<void> {
  await buildPracticeField();
  await uploadRuntime({ kind: "practice-field" });
}

export async function publishRistretto(): Promise<void> {
  await buildRistretto();
  // No verify step anymore - the sha is content-derived from the
  // build output, so the upload's key is always correct.
  await uploadRistretto();
}

export async function publishModels(): Promise<void> {
  await buildModels();
  await uploadModels();
}
