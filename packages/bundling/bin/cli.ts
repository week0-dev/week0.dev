#!/usr/bin/env -S tsx
// Single entrypoint for every bundle pipeline step. CI calls `ci`; local
// devs call individual subcommands. The behavior is identical across both.
import { buildClasslib } from "../src/commands/build-classlib.ts";
import { buildJdk } from "../src/commands/build-jdk.ts";
import { buildPracticeField } from "../src/commands/build-practice-field.ts";
import { buildTeavm } from "../src/commands/build-teavm.ts";
import { buildWpilib } from "../src/commands/build-wpilib.ts";
import { seedLocal } from "../src/commands/seed-local.ts";
import { stageClasslib } from "../src/commands/stage-classlib.ts";
import { stageTeavm } from "../src/commands/stage-teavm.ts";
import { uploadCompileClasslib } from "../src/commands/upload-compile-classlib.ts";
import { uploadRuntime } from "../src/commands/upload-runtime.ts";
import { uploadTeavm } from "../src/commands/upload-teavm.ts";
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
  "seed-local": seedLocal,
  // Composite: what bundles.yml runs end-to-end. Sequential —
  // upload-compile-classlib + upload-runtime both need build-jdk's
  // output on disk (extracted jmods for the classlib fragment, the
  // packaged tar.gz for the runtime bundle). The compile-classlib
  // upload happens before upload-runtime so a bundles-yml failure
  // between them doesn't leave the compile side missing while runtime
  // is up-to-date. teavm is built + uploaded first because stage-teavm
  // consumers (web dev, pipeline tests) depend on it being in R2.
  // buildWpilib runs before uploadRuntime so RUNTIME_BUNDLES's wpilib
  // entry has bytes on disk to push.
  async ci() {
    const t0 = Date.now();
    const phase = (name: string) => {
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`\n=== ci: ${name}  (+${elapsed}s) ===`);
    };
    phase("build-teavm");
    await buildTeavm();
    phase("upload-teavm");
    await uploadTeavm();
    phase("build-jdk");
    await buildJdk();
    phase("upload-compile-classlib (corretto)");
    await uploadCompileClasslib();
    phase("build-wpilib");
    await buildWpilib();
    phase("build-practice-field");
    await buildPracticeField();
    phase("upload-runtime (jdk + wpilib + practice-field bundles)");
    await uploadRuntime();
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
