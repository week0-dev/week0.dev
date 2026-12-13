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
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { TEAVM_PIN } from "../catalog.ts";
import { pkgRoot, teavmStageDir } from "../paths.ts";

// `gzip`      — wasm comes out of Gradle raw; we compress it at stage time
//               so the browser downloads ~1.6 MB instead of 4.9 MB.
// `rename-gz` — the two classlib `.bin` blobs are already single-member gzip
//               (Gradle emits them that way for TeaVM's `setSdk()`); we just
//               give the filename an honest `.gz` suffix. No byte changes.
// `copy`      — straight file copy (the JS runtime harness).
type Transform = "gzip" | "rename-gz" | "copy";

const ARTIFACTS: readonly {
  srcRelative: string;
  dstName: string;
  transform: Transform;
}[] = [
  {
    srcRelative: "generated/teavm/wasm-gc/compiler.wasm",
    dstName: "compiler.wasm.gz",
    transform: "gzip",
  },
  {
    srcRelative: "generated/teavm/wasm-gc/compiler.wasm-runtime.js",
    dstName: "compiler.wasm-runtime.js",
    transform: "copy",
  },
  {
    srcRelative: "classlib/compile-classlib-teavm.bin",
    dstName: "compile-classlib-teavm.bin.gz",
    transform: "rename-gz",
  },
  {
    srcRelative: "classlib/runtime-classlib-teavm.bin",
    dstName: "runtime-classlib-teavm.bin.gz",
    transform: "rename-gz",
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

  for (const { srcRelative, dstName, transform } of ARTIFACTS) {
    const src = join(compilerBuildDir, srcRelative);
    if (!existsSync(src)) {
      // Early-signal a missing artifact rather than failing at the copy
      // with a less obvious ENOENT. If this fires the Gradle task graph
      // changed upstream and ARTIFACTS needs updating.
      throw new Error(
        `expected teavm-javac artifact missing: ${src} — upstream build layout may have changed`,
      );
    }
    const distPath = join(distDir, dstName);
    const stagePath = join(stageDir, dstName);
    let bytes: Buffer;
    if (transform === "gzip") {
      bytes = gzipSync(readFileSync(src), { level: 9 });
      writeFileSync(distPath, bytes);
      writeFileSync(stagePath, bytes);
    } else {
      // `rename-gz` is byte-identical to `copy`; the suffix change is the
      // only difference and that's encoded in `dstName`.
      copyFileSync(src, distPath);
      copyFileSync(src, stagePath);
      bytes = readFileSync(distPath);
    }
    const srcMb = (statSync(src).size / 1024 / 1024).toFixed(1);
    const dstMb = (bytes.length / 1024 / 1024).toFixed(1);
    const note =
      transform === "gzip"
        ? `  ${dstName}  (${srcMb} MB → ${dstMb} MB gzip)`
        : `  ${dstName}  (${dstMb} MB)`;
    console.log(note);
  }

  // Emit the pin into both dirs so the web app can import it via
  // `@week0/teavm-compiler/pin.js` and know which R2 keys to fetch
  // without pulling @week0/bundling (a Node CLI) into the Worker bundle.
  // Pair with a .d.ts so tsc resolves the JS import under strict mode.
  const pinJs = `export const TEAVM_PIN = ${JSON.stringify(TEAVM_PIN)};\n`;
  const pinDts = `export declare const TEAVM_PIN: string;\n`;
  writeFileSync(join(distDir, "pin.js"), pinJs);
  writeFileSync(join(distDir, "pin.d.ts"), pinDts);
  writeFileSync(join(stageDir, "pin.js"), pinJs);
  writeFileSync(join(stageDir, "pin.d.ts"), pinDts);

  console.log(
    `[build-teavm] done in ${((Date.now() - t0) / 1000).toFixed(1)}s — staged to ${stageDir} and ${distDir}`,
  );
}
