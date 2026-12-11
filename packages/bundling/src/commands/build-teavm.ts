// Build teavm-javac from the vendored submodule and stage the four
// artifacts (compiler.wasm, compiler.wasm-runtime.js,
// compile-classlib-teavm.bin, runtime-classlib-teavm.bin) into both
// `packages/webassembly/teavm-compiler/dist/` (where the app imports
// from) and `packages/bundling/dist/teavm/<pin>/` (where
// `upload-teavm` reads from for R2 publication).
//
// teavm-javac builds in two phases: (1) download OpenJDK 25 langtools
// from GitHub via the submodule's `jdk.revision` pin + compile them
// into a bootstrap tooling jar (~1 minute cold, cached afterwards);
// (2) use that bootstrap to produce the WASM compiler + classlib bins
// (~1 minute). Tests are skipped — they require a browser runner
// (BrowserRunner → Chrome ProcessBuilder) which isn't needed for
// just producing the artifacts.

import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { TEAVM_PIN } from "../catalog.ts";
import { pkgRoot, teavmStageDir } from "../paths.ts";

const ARTIFACTS: readonly {
  name: string;
  srcRelative: string;
}[] = [
  {
    name: "compiler.wasm",
    srcRelative: "generated/teavm/wasm-gc/compiler.wasm",
  },
  {
    name: "compiler.wasm-runtime.js",
    srcRelative: "generated/teavm/wasm-gc/compiler.wasm-runtime.js",
  },
  {
    name: "compile-classlib-teavm.bin",
    srcRelative: "classlib/compile-classlib-teavm.bin",
  },
  {
    name: "runtime-classlib-teavm.bin",
    srcRelative: "classlib/runtime-classlib-teavm.bin",
  },
];

function teavmJavacRoot(): string {
  // packages/bundling → repo-root/vendor/teavm-javac
  return join(pkgRoot(), "..", "..", "vendor", "teavm-javac");
}

function gradlewPath(): string {
  return join(teavmJavacRoot(), "gradlew");
}

/** Pick a JDK Gradle 9 can parse. Shares the same probe set as
 *  `build-wpilib`. teavm-javac's build downloads its own JDK 25
 *  langtools from GitHub, so the host JDK only needs to be ≥21 for
 *  Gradle itself. */
function pickGradleJdk(): string | undefined {
  if (process.env.TEAVM_JDK_HOME) return process.env.TEAVM_JDK_HOME;
  if (process.env.WPILIB_JDK_HOME) return process.env.WPILIB_JDK_HOME;
  const candidates = [
    "/usr/lib/jvm/java-25-openjdk",
    "/usr/lib/jvm/jdk-25",
    "/usr/lib/jvm/temurin-25",
    "/opt/homebrew/opt/openjdk@25",
    "/Library/Java/JavaVirtualMachines/jdk-25.jdk/Contents/Home",
    "/usr/lib/jvm/java-21-openjdk",
    "/usr/lib/jvm/temurin-21",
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

/** Verify the submodule is actually checked out. A CI job with
 *  `submodules: false` (or a local clone without `--recursive`) leaves
 *  `vendor/teavm-javac/` empty; calling `spawn(./gradlew)` then fails
 *  with a bare ENOENT. This preflight gives a human-readable error
 *  with the fix. */
function assertSubmoduleReady(): void {
  const root = teavmJavacRoot();
  const wrapper = gradlewPath();
  if (!existsSync(wrapper)) {
    throw new Error(
      [
        `teavm-javac submodule not initialized at ${root}.`,
        `expected executable: ${wrapper}`,
        `fix:  git submodule update --init --recursive vendor/teavm-javac`,
        `(or re-checkout with \`actions/checkout@v4 { submodules: recursive }\` in CI)`,
      ].join("\n  "),
    );
  }
  try {
    const st = statSync(wrapper);
    if (!st.isFile()) {
      throw new Error(`${wrapper} exists but is not a regular file`);
    }
  } catch (err) {
    throw new Error(`stat ${wrapper}: ${(err as Error).message}`);
  }
}

function runGradle(tasks: readonly string[]): Promise<void> {
  // -x test skips the browser-runner test task (needs Chrome).
  // --no-daemon keeps Gradle's lifecycle stateless — good hygiene in
  // a build that downloads 100MB of langtools on first run.
  const args = [...tasks, "-x", "test", "--no-daemon"];
  const env = { ...process.env };
  const jdkHome = pickGradleJdk();
  if (jdkHome) {
    env.JAVA_HOME = jdkHome;
    env.PATH = `${jdkHome}/bin:${env.PATH ?? ""}`;
    console.log(`  JAVA_HOME = ${jdkHome}`);
  } else if (!env.JAVA_HOME) {
    console.log(
      "  warning: no JAVA_HOME set and no JDK 25 found at known paths — Gradle may reject ambient Java 26+.",
    );
  } else {
    console.log(`  JAVA_HOME = ${env.JAVA_HOME}  (ambient)`);
  }
  console.log(`  gradlew   = ${gradlewPath()}`);
  console.log(`  cwd       = ${teavmJavacRoot()}`);
  console.log(`  args      = ${args.join(" ")}`);
  return new Promise((resolve, reject) => {
    const child = spawn(gradlewPath(), args, {
      cwd: teavmJavacRoot(),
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

export async function buildTeavm(): Promise<void> {
  const t0 = Date.now();
  console.log(`[build-teavm] starting`);
  assertSubmoduleReady();
  console.log(
    `[build-teavm] Gradle: :compiler:build  (in ${teavmJavacRoot()})`,
  );
  // Skip the `build` meta-task's test dependency — ask for exactly
  // the artifact-producing tasks. Gradle resolves the DAG from
  // generate+compile dependencies.
  await runGradle([
    ":compiler:buildWasmGC",
    ":compiler:buildTeaVMClassLib",
    ":compiler:generateClassLib",
  ]);
  console.log(
    `[build-teavm] Gradle finished in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );

  const compilerBuildDir = join(teavmJavacRoot(), "compiler", "build");

  // Stage into packages/bundling/dist/teavm/<pin>/ (for upload-teavm).
  const distDir = join(pkgRoot(), "dist", "teavm", TEAVM_PIN);
  rmSync(distDir, { recursive: true, force: true });
  mkdirSync(distDir, { recursive: true });

  // And into packages/webassembly/teavm-compiler/dist/ (for local dev
  // + tests — this is the path the app imports artifacts from via
  // `@week0/teavm-compiler/<file>`).
  const stageDir = teavmStageDir();
  mkdirSync(stageDir, { recursive: true });

  for (const { name, srcRelative } of ARTIFACTS) {
    const src = join(compilerBuildDir, srcRelative);
    if (!existsSync(src)) {
      // Early-signal a missing artifact rather than failing at the copy
      // with a less obvious ENOENT. If this fires the Gradle task graph
      // changed upstream and ARTIFACTS needs updating.
      throw new Error(
        `expected teavm-javac artifact missing: ${src} — upstream build layout may have changed`,
      );
    }
    const distPath = join(distDir, name);
    const stagePath = join(stageDir, name);
    copyFileSync(src, distPath);
    copyFileSync(src, stagePath);
    const size = statSync(src).size;
    console.log(`  ${name}  (${(size / 1024 / 1024).toFixed(1)} MB)`);
  }
  console.log(
    `[build-teavm] done in ${((Date.now() - t0) / 1000).toFixed(1)}s — staged to ${stageDir} and ${distDir}`,
  );
}
