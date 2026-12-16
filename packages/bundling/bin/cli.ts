#!/usr/bin/env -S tsx
// Single entrypoint for every bundle pipeline step. The bundles.yml
// matrix calls `publish-<bundle>`; local devs call individual
// subcommands. The behavior is identical across both.
import { buildClasslib } from "../src/commands/build-classlib.ts";
import { buildJdk } from "../src/commands/build-jdk.ts";
import { buildPracticeField } from "../src/commands/build-practice-field.ts";
import { buildRistretto } from "../src/commands/build-ristretto.ts";
import { buildTeavm } from "../src/commands/build-teavm.ts";
import { buildWpilib } from "../src/commands/build-wpilib.ts";
import { computeRistrettoPin } from "../src/commands/compute-ristretto-pin.ts";
import {
  publishJdk,
  publishPracticeField,
  publishRistretto,
  publishTeavm,
  publishWpilib,
} from "../src/commands/publish.ts";
import { seedLocal } from "../src/commands/seed-local.ts";
import { stageClasslib } from "../src/commands/stage-classlib.ts";
import { stageRistretto } from "../src/commands/stage-ristretto.ts";
import { stageTeavm } from "../src/commands/stage-teavm.ts";
import { uploadCompileClasslib } from "../src/commands/upload-compile-classlib.ts";
import { uploadRistretto } from "../src/commands/upload-ristretto.ts";
import { uploadRuntime } from "../src/commands/upload-runtime.ts";
import { uploadTeavm } from "../src/commands/upload-teavm.ts";
import { verifyRistrettoPin } from "../src/commands/verify-ristretto-pin.ts";
import { JDK_PIN } from "../src/catalog.ts";
import { pkgRoot } from "../src/paths.ts";
import { join } from "node:path";

const COMMANDS: Record<string, () => Promise<void>> = {
  "build-teavm": buildTeavm,
  "upload-teavm": uploadTeavm,
  "stage-teavm": stageTeavm,
  "build-jdk": buildJdk,
  async "build-classlib-jdk"() {
    // Convenience wrapper: build a classlib fragment from the locally
    // extracted java.base.jmod + jdk.zipfs.jmod and write to
    // dist/jdk/<pin>/classlib.bin.gz (one per module, concatenated
    // later by compose.ts). Uses whatever `build-jdk` already staged.
    const work = join(pkgRoot(), "work", "jdk", JDK_PIN);
    const extractedJmods = join(work, "extracted", "jmods");
    const out = join(pkgRoot(), "dist", "jdk", JDK_PIN, "classlib.bin.gz");
    await buildClasslib({
      archivePath: join(extractedJmods, "java.base.jmod"),
      outPath: out,
      entryPrefix: "classes/",
    });
  },
  "stage-classlib": stageClasslib,
  "upload-compile-classlib": uploadCompileClasslib,
  "build-wpilib": buildWpilib,
  "build-practice-field": buildPracticeField,
  "upload-runtime": uploadRuntime,
  "build-ristretto": buildRistretto,
  "upload-ristretto": uploadRistretto,
  "stage-ristretto": stageRistretto,
  "compute-ristretto-pin": computeRistrettoPin,
  "verify-ristretto-pin": verifyRistrettoPin,
  "publish-teavm": publishTeavm,
  "publish-jdk": publishJdk,
  "publish-wpilib": publishWpilib,
  "publish-practice-field": publishPracticeField,
  "publish-ristretto": publishRistretto,
  "seed-local": seedLocal,
  // Composite: serial fan-out across every publish-*. The bundles.yml
  // CI workflow no longer invokes this (the matrix calls
  // `publish-<bundle>` per shard in parallel) — it exists as a local
  // convenience for devs who want to build and upload everything from
  // their machine in one invocation. Sequential so Gradle + cargo
  // don't fight over CPU + build caches. Idempotent via putIfMissing.
  async ci() {
    const t0 = Date.now();
    const phase = (name: string) => {
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`\n=== ci: ${name}  (+${elapsed}s) ===`);
    };
    phase("publish-teavm");
    await publishTeavm();
    phase("publish-jdk");
    await publishJdk();
    phase("publish-wpilib");
    await publishWpilib();
    phase("publish-practice-field");
    await publishPracticeField();
    phase("publish-ristretto");
    await publishRistretto();
    console.log(`\nci complete in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  },
};

const cmd = process.argv[2];
if (!cmd || !COMMANDS[cmd]) {
  console.error(`Usage: bundling <${Object.keys(COMMANDS).join(" | ")}>`);
  process.exit(cmd ? 2 : 1);
}

try {
  await COMMANDS[cmd]!();
  console.log("Done.");
} catch (err) {
  const e = err as Error;
  console.error(e.stack ?? e.message ?? String(err));
  process.exit(1);
}
