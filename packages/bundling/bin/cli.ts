#!/usr/bin/env -S tsx
// Single entrypoint for every bundle pipeline step. The bundles.yml
// matrix calls `publish-<bundle>`; local devs invoke `just bundle-local`,
// which shells out to `seed-local` here.
import { buildClasslib } from "../src/commands/build-classlib.ts";
import { buildJdk } from "../src/commands/build-jdk.ts";
import { buildModels } from "../src/commands/build-models.ts";
import { buildPracticeField } from "../src/commands/build-practice-field.ts";
import { buildRistretto } from "../src/commands/build-ristretto.ts";
import { buildTeavm } from "../src/commands/build-teavm.ts";
import { buildWpilib } from "../src/commands/build-wpilib.ts";
import { promoteProd } from "../src/commands/promote-prod.ts";
import {
  publishJdk,
  publishModels,
  publishPracticeField,
  publishRistretto,
  publishTeavm,
  publishWpilib,
} from "../src/commands/publish.ts";
import { seedLocal } from "../src/commands/seed-local.ts";
import { stageClasslib } from "../src/commands/stage-classlib.ts";
import { stageModels } from "../src/commands/stage-models.ts";
import { stageRistretto } from "../src/commands/stage-ristretto.ts";
import { stageTeavm } from "../src/commands/stage-teavm.ts";
import { uploadCompileClasslib } from "../src/commands/upload-compile-classlib.ts";
import { uploadModels } from "../src/commands/upload-models.ts";
import { uploadRistretto } from "../src/commands/upload-ristretto.ts";
import { uploadRuntime } from "../src/commands/upload-runtime.ts";
import { uploadTeavm } from "../src/commands/upload-teavm.ts";
import { pkgRoot } from "../src/paths.ts";
import { join } from "node:path";

const COMMANDS: Record<string, () => Promise<void>> = {
  "build-teavm": buildTeavm,
  "upload-teavm": uploadTeavm,
  "stage-teavm": stageTeavm,
  "build-jdk": buildJdk,
  async "build-classlib-jdk"() {
    // Build a classlib fragment from the locally extracted
    // java.base.jmod + jdk.zipfs.jmod and write to
    // dist/jdk/current/classlib.bin.gz. upload-compile-classlib picks
    // it up and keys R2 under the JDK bundle's sha.
    const work = join(pkgRoot(), "work", "jdk", "current");
    const extractedJmods = join(work, "extracted", "jmods");
    const out = join(pkgRoot(), "dist", "jdk", "current", "classlib.bin.gz");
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
  "build-models": buildModels,
  "upload-models": uploadModels,
  "stage-models": stageModels,
  "publish-teavm": publishTeavm,
  "publish-jdk": publishJdk,
  "publish-wpilib": publishWpilib,
  "publish-practice-field": publishPracticeField,
  "publish-ristretto": publishRistretto,
  "publish-models": publishModels,
  "promote-prod": promoteProd,
  "seed-local": seedLocal,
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
