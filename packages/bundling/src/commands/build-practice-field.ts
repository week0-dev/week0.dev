// Build the first-party practice-field.jar via its Gradle project and
// pack it into a runtime bundle tar.gz. Companion to build-wpilib.ts but
// simpler: one root project, one jar, no native concerns.
//
// The Java surface here declares `native` methods (e.g.
// `dev.week0.practice.Robot.probe()`) that the runtime wasm resolves
// via ConfigurationBuilder::intrinsic — see
// `crates/runtime/src/component/intrinsics/practice_field.rs`. This
// bundle only ships the classfiles so classload succeeds; the native
// bodies live in Rust.

import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, mkdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";

import { PRACTICE_FIELD_PIN, RUNTIME_BUNDLES } from "../catalog.ts";
import { bundleDistPath, pkgRoot } from "../paths.ts";

function practiceFieldRoot(): string {
  // packages/bundling → repo-root/packages/practice-field/java
  return join(pkgRoot(), "..", "practice-field", "java");
}

// Same Java 25 probe strategy as build-wpilib.ts — Gradle 9 rejects
// classfile major versions beyond its supported range (69 = Java 25),
// so we point JAVA_HOME at a JDK 25 install if we can find one, falling
// back to the ambient JVM otherwise.
function pickGradleJdk(): string | undefined {
  if (process.env.PRACTICE_FIELD_JDK_HOME) {
    return process.env.PRACTICE_FIELD_JDK_HOME;
  }
  const candidates = [
    "/usr/lib/jvm/java-25-openjdk",
    "/usr/lib/jvm/jdk-25",
    "/usr/lib/jvm/temurin-25",
    "/opt/homebrew/opt/openjdk@25",
    "/Library/Java/JavaVirtualMachines/jdk-25.jdk/Contents/Home",
  ];
  for (const path of candidates) {
    try {
      const st = statSync(path);
      if (st.isDirectory()) return path;
    } catch {
      /* not present */
    }
  }
  return undefined;
}

function runGradle(tasks: readonly string[]): Promise<void> {
  const args = [...tasks, "--no-daemon"];
  const env = { ...process.env };
  const jdkHome = pickGradleJdk();
  if (jdkHome) {
    env.JAVA_HOME = jdkHome;
    env.PATH = `${jdkHome}/bin:${env.PATH ?? ""}`;
    console.log(`  JAVA_HOME = ${jdkHome}`);
  } else if (!process.env.JAVA_HOME) {
    console.log(
      "  warning: no JAVA_HOME set and no JDK 25 found at known paths — Gradle may reject ambient Java 26+.",
    );
  } else {
    console.log(`  JAVA_HOME = ${env.JAVA_HOME}  (ambient)`);
  }
  console.log(`  cwd  = ${practiceFieldRoot()}`);
  console.log(`  args = gradle ${args.join(" ")}`);
  return new Promise((resolve, reject) => {
    const child = spawn("gradle", args, {
      cwd: practiceFieldRoot(),
      stdio: "inherit",
      env,
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`gradle ${args.join(" ")} exited ${code}`));
    });
    child.on("error", (err) =>
      reject(
        new Error(
          `failed to spawn gradle: ${(err as NodeJS.ErrnoException).code ?? ""} ${err.message}`,
        ),
      ),
    );
  });
}

export async function buildPracticeField(): Promise<void> {
  const t0 = Date.now();
  console.log("[build-practice-field] starting");
  const bundle = RUNTIME_BUNDLES.find((b) => b.kind === "practice-field");
  if (!bundle) {
    throw new Error("practice-field runtime bundle missing from catalog");
  }
  const out = bundleDistPath("practice-field", PRACTICE_FIELD_PIN);
  mkdirSync(dirname(out), { recursive: true });

  console.log("[build-practice-field] Gradle: :jar");
  const gradleStart = Date.now();
  await runGradle([":jar"]);
  console.log(
    `[build-practice-field] Gradle finished in ${((Date.now() - gradleStart) / 1000).toFixed(1)}s`,
  );

  const builtJar = join(
    practiceFieldRoot(),
    "build",
    "libs",
    "practice-field.jar",
  );
  const size = statSync(builtJar).size;
  console.log(
    `  practice-field.jar  ← ${builtJar}  (${(size / 1024).toFixed(1)} KB)`,
  );

  // Stage into its own dir so `tar -C stage` pulls in just the jar at
  // the top of the archive (matches wpilib's layout).
  const stage = join(pkgRoot(), "work", "practice-field", PRACTICE_FIELD_PIN);
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  const link = join(stage, "practice-field.jar");
  const cp = spawnSync("cp", [builtJar, link]);
  if (cp.status !== 0) {
    throw new Error(
      `cp ${builtJar} → ${link} failed (${cp.status}): ${String(cp.stderr)}`,
    );
  }

  console.log(`Writing ${out}`);
  const tar = spawn(
    "tar",
    ["cf", "-", "-C", stage, "--format=ustar", ...bundle.keep],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const tarExit = new Promise<void>((resolve, reject) => {
    tar.on("error", reject);
    tar.on("exit", (code, signal) =>
      code === 0
        ? resolve()
        : reject(
            new Error(`tar cf exited ${code}${signal ? ` (${signal})` : ""}`),
          ),
    );
  });
  const gzip = createGzip({ level: 9 });
  await Promise.all([
    tarExit,
    pipeline(tar.stdout!, gzip, createWriteStream(out)),
  ]);

  const outSize = statSync(out).size;
  console.log(`  bundle.tar.gz = ${(outSize / 1024).toFixed(1)} KB`);
  console.log(
    `[build-practice-field] done in ${((Date.now() - t0) / 1000).toFixed(1)}s → ${out}`,
  );
}
