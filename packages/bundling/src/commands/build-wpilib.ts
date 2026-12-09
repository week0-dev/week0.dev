// Build WPILib's Java JARs from the vendored submodule and pack them
// into the runtime bundle tar.gz. "Strip JNI artifacts" here means:
// drop every non-Java-jar output (`-linuxx86-64` classifier jars that
// embed .so blobs, platform-specific native zips, sources + javadoc
// jars), keep only the plain Java jars listed under the bundle's
// `keep` field. Bytecode inside those jars is NOT rewritten — upstream
// wpilibj.jar ships pure classfiles + resources, and shipping it
// unchanged is the explicit commitment in `wpilib-sim/00-overview.md`.
//
// The actual native boundary is handled elsewhere: WPILib's static
// initializers call `System.loadLibrary("wpimathjni")` etc., which
// ristretto's intrinsic registry satisfies (wpilib-sim phase 1
// bridges the actual natives; this bundle just makes the classes
// available for classload).

import { spawnSync } from "node:child_process";
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { createGzip } from "node:zlib";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { RUNTIME_BUNDLES, WPILIB_PIN } from "../catalog.ts";
import { bundleDistPath, pkgRoot } from "../paths.ts";

// Gradle subprojects corresponding to each kept jar. Order matches
// RUNTIME_BUNDLES[wpilib].keep so the Gradle task list is parallel to
// the jar list — easier to extend later.
const SUBPROJECTS = ["wpilibj", "wpimath", "wpiutil", "hal"] as const;

// Native-extension suffixes we actively reject if any slip through. The
// native code lives in sibling classifier jars we never copy, so these
// shouldn't appear — but a future upstream change could inline them.
// Fail loud if that happens.
const FORBIDDEN_NATIVE_SUFFIXES = [".so", ".dll", ".dylib", ".jnilib"];

function allwpilibRoot(): string {
  // packages/bundling → repo-root/vendor/allwpilib
  return join(pkgRoot(), "..", "..", "vendor", "allwpilib");
}

function gradlewPath(): string {
  return join(allwpilibRoot(), "gradlew");
}

/** Mirror of the preflight in `build-teavm.ts`: give a clear error
 *  when the submodule is missing, instead of a bare ENOENT from
 *  spawn. Catches CI runs that forgot `submodules: recursive`. */
function assertSubmoduleReady(): void {
  const root = allwpilibRoot();
  const wrapper = gradlewPath();
  if (!existsSync(wrapper)) {
    throw new Error(
      [
        `allwpilib submodule not initialized at ${root}.`,
        `expected executable: ${wrapper}`,
        `fix:  git submodule update --init --recursive vendor/allwpilib`,
        `(or re-checkout with \`actions/checkout@v4 { submodules: recursive }\` in CI)`,
      ].join("\n  "),
    );
  }
}

/** Pick a JDK Gradle 9 can parse. Gradle 9.4 supports up to classfile
 *  major 69 (Java 25); 70 = Java 26 trips it; 71 = Java 27 breaks the
 *  build-script semantic analysis. If WPILIB_JDK_HOME is set, prefer it;
 *  otherwise probe a handful of distro paths for a Java 25 install.
 *  Returns undefined when no override is needed (ambient Java is fine). */
function pickGradleJdk(): string | undefined {
  if (process.env.WPILIB_JDK_HOME) return process.env.WPILIB_JDK_HOME;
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
  // -PskipNativeBuild=true tells allwpilib's shared build config to
  // bypass C++ native tasks so we can build pure-Java jars without a
  // C++ toolchain. If a future upstream change renames the flag,
  // Gradle will just build what it can and silently try to invoke
  // C++ for the parts it doesn't recognize — which fails loud.
  const args = [
    ...tasks,
    "-PskipNativeBuild=true",
    "-x",
    "test",
    "-x",
    "check",
    "--no-daemon",
  ];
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
  console.log(`  gradlew   = ${gradlewPath()}`);
  console.log(`  cwd       = ${allwpilibRoot()}`);
  console.log(`  args      = ${args.join(" ")}`);
  return new Promise((resolve, reject) => {
    const child = spawn(gradlewPath(), args, {
      cwd: allwpilibRoot(),
      stdio: "inherit",
      env,
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`gradlew ${args.join(" ")} exited ${code}`));
    });
    child.on("error", (err) =>
      reject(
        new Error(
          `failed to spawn ${gradlewPath()}: ${(err as NodeJS.ErrnoException).code ?? ""} ${err.message}`,
        ),
      ),
    );
  });
}

/** Find a built jar for a subproject. Gradle writes either
 *  `<sub>/build/libs/<sub>.jar` (no version — observed in this alpha)
 *  or `<sub>/build/libs/<sub>-<version>.jar`. There may also be
 *  `-sources.jar` / `-javadoc.jar` / per-platform classifier jars
 *  (e.g. `-linuxx86-64.jar`) we must reject. */
function findMainJar(sub: string): string {
  const libs = join(allwpilibRoot(), sub, "build", "libs");
  const entries = readdirSync(libs);
  const candidates = entries.filter((name) => {
    if (!name.endsWith(".jar")) return false;
    if (name.endsWith("-sources.jar")) return false;
    if (name.endsWith("-javadoc.jar")) return false;
    // Reject per-platform classifier jars.
    if (/-(linux|osx|mac|windows|systemcore)/i.test(name)) return false;
    // Accept exact `<sub>.jar` OR `<sub>-<something>.jar`.
    return name === `${sub}.jar` || name.startsWith(`${sub}-`);
  });
  if (candidates.length === 0) {
    throw new Error(
      `no main jar for subproject '${sub}' in ${libs} (entries: ${entries.join(", ")})`,
    );
  }
  if (candidates.length > 1) {
    // Prefer the unversioned name when both exist.
    const exact = candidates.find((n) => n === `${sub}.jar`);
    if (exact) return join(libs, exact);
    throw new Error(
      `ambiguous main jar for '${sub}' in ${libs}: ${candidates.join(", ")}`,
    );
  }
  return join(libs, candidates[0]!);
}

/** Zip -Z1 the jar and bail if any native suffix is present. */
function auditNoNativeEntries(jarPath: string): void {
  const res = spawnSync("unzip", ["-Z1", jarPath], { encoding: "utf-8" });
  if (res.status !== 0 && res.status !== 1) {
    throw new Error(`unzip -Z1 ${jarPath} failed: ${res.stderr}`);
  }
  const entries = res.stdout.split("\n").filter(Boolean);
  const offenders = entries.filter((name) =>
    FORBIDDEN_NATIVE_SUFFIXES.some((suffix) => name.endsWith(suffix)),
  );
  if (offenders.length > 0) {
    throw new Error(
      `${jarPath} contains native entries we must not ship: ${offenders.join(", ")}`,
    );
  }
}

export async function buildWpilib(): Promise<void> {
  const t0 = Date.now();
  console.log(`[build-wpilib] starting`);
  assertSubmoduleReady();
  const bundle = RUNTIME_BUNDLES.find((b) => b.kind === "wpilib");
  if (!bundle) {
    throw new Error("wpilib runtime bundle missing from catalog");
  }
  const out = bundleDistPath("wpilib", WPILIB_PIN);
  mkdirSync(dirname(out), { recursive: true });

  const tasks = SUBPROJECTS.map((sub) => `:${sub}:jar`);
  console.log(`[build-wpilib] Gradle: ${tasks.join(" ")}`);
  const gradleStart = Date.now();
  await runGradle(tasks);
  console.log(
    `[build-wpilib] Gradle finished in ${((Date.now() - gradleStart) / 1000).toFixed(1)}s`,
  );

  // Collect produced jars and normalize their names to the bundle's
  // `keep` list — the manifest's `classpathJars` is `wpilibj.jar`, not
  // `wpilibj-2027.0.0-alpha-8-g…jar`. Renaming at pack time keeps the
  // classpath declaration stable across submodule bumps.
  type Staged = { src: string; name: string };
  const staged: Staged[] = SUBPROJECTS.map((sub, i) => ({
    src: findMainJar(sub),
    name: bundle.keep[i]!,
  }));

  for (const { src, name } of staged) {
    auditNoNativeEntries(src);
    const size = statSync(src).size;
    console.log(`  ${name}  ← ${src}  (${(size / 1024 / 1024).toFixed(1)} MB)`);
  }

  // Build a staging dir with renamed jars, then tar from it.
  const stage = join(pkgRoot(), "work", "wpilib", WPILIB_PIN, "stage");
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  for (const { src, name } of staged) {
    const link = join(stage, name);
    // Copy rather than symlink: tar cf would need `-h` to follow links,
    // and the staged dir is small — simplicity wins.
    const buf = spawnSync("cp", [src, link]);
    if (buf.status !== 0) {
      throw new Error(
        `cp ${src} → ${link} failed (${buf.status}): ${String(buf.stderr)}`,
      );
    }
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
  console.log(`  bundle.tar.gz = ${(outSize / 1024 / 1024).toFixed(1)} MB`);
  console.log(
    `[build-wpilib] done in ${((Date.now() - t0) / 1000).toFixed(1)}s → ${out}`,
  );
}
