// Per-bundle build + upload composites invoked by the bundles.yml
// matrix. One entrypoint per bundle keeps each matrix shard's step
// list identical (checkout → setup toolchains → pnpm install →
// publish-$BUNDLE), and the CI yaml doesn't need to know which Node
// subcommands chain together for a given bundle.

import { buildJdk } from "./build-jdk.ts";
import { buildPracticeField } from "./build-practice-field.ts";
import { buildRistretto } from "./build-ristretto.ts";
import { buildTeavm } from "./build-teavm.ts";
import { buildWpilib } from "./build-wpilib.ts";
import { uploadCompileClasslib } from "./upload-compile-classlib.ts";
import { uploadRistretto } from "./upload-ristretto.ts";
import { uploadRuntime } from "./upload-runtime.ts";
import { uploadTeavm } from "./upload-teavm.ts";
import { verifyRistrettoPin } from "./verify-ristretto-pin.ts";

export async function publishTeavm(): Promise<void> {
  await buildTeavm();
  await uploadTeavm();
}

export async function publishJdk(): Promise<void> {
  await buildJdk();
  // Corretto classlib fragment is derived from the extracted jmods —
  // same build inputs, so it ships in the jdk shard rather than a
  // dedicated one.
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
  // Fail fast if the committed pin doesn't match the content hash of
  // what we just built — the upload would still succeed under a new
  // key, but the committed RUNTIME_PIN would point at stale bytes.
  await verifyRistrettoPin();
  await uploadRistretto();
}
