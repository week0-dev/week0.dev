// Build the ristretto-based runtime: `cargo build --release -p runtime
// --target wasm32-wasip2` for the raw component, then
// `packages/webassembly/runtime/scripts/build.ts` (jco transpile) to
// produce the JS shim + split core wasms at
// `packages/webassembly/runtime/dist/`.
//
// Two shell-outs rather than in-process bindings - cargo and jco both
// own their own IO, and the CLI's job is just orchestration.

import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { logger } from "@week0/logging";
import { pkgRoot, runtimeDistDir } from "../paths.ts";

const log = logger.child({ scope: "bundling:build-ristretto" });

function repoRoot(): string {
  // packages/bundling → repo root
  return join(pkgRoot(), "..", "..");
}

function ristrettoSubmoduleRoot(): string {
  return join(repoRoot(), "crates", "ristretto");
}

function assertSubmoduleReady(): void {
  const root = ristrettoSubmoduleRoot();
  // `crates/ristretto` is a submodule; a non-recursive checkout leaves
  // the directory empty. Catch it before cargo spends a minute compiling
  // dependent crates only to fail resolving ristretto itself.
  const cargoToml = join(root, "Cargo.toml");
  if (!existsSync(cargoToml)) {
    throw new Error(
      [
        `ristretto submodule not initialized at ${root}.`,
        `expected: ${cargoToml}`,
        `fix:  git submodule update --init --recursive crates/ristretto`,
      ].join("\n  "),
    );
  }
}

function run(
  cmd: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv = {},
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: repoRoot(),
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(" ")} exited ${code}`));
    });
    child.on("error", (err) =>
      reject(
        new Error(
          `failed to spawn ${cmd}: ${(err as NodeJS.ErrnoException).code ?? ""} ${err.message}`,
        ),
      ),
    );
  });
}

export async function buildRistretto(): Promise<void> {
  const t0 = Date.now();
  log.info(`[build-ristretto] starting`);
  assertSubmoduleReady();

  // Mirror the flags ci.yml used to carry. The stack-size link arg
  // lifts wasm's default 1 MB stack to 8 MB - ristretto's interpreter
  // recurses deeply through generic method dispatch and blows the
  // default before anything useful runs. RUSTC_BOOTSTRAP enables the
  // nightly features some ristretto crates lean on while we stay on
  // stable.
  await run(
    "cargo",
    ["build", "--release", "-p", "runtime", "--target", "wasm32-wasip2"],
    {
      RUSTC_BOOTSTRAP: "1",
      CARGO_TARGET_WASM32_WASIP2_RUSTFLAGS: "-C link-arg=-zstack-size=8388608",
    },
  );

  // jco transpile step. Writes into packages/webassembly/runtime/dist/.
  // The build script derives the wasm path from its own __dirname, so we
  // just need to invoke it; no cwd gymnastics needed beyond repo root.
  const buildScript = join(
    repoRoot(),
    "packages",
    "webassembly",
    "runtime",
    "scripts",
    "build.ts",
  );
  await run("pnpm", ["exec", "tsx", buildScript]);

  const dist = runtimeDistDir();
  if (!existsSync(dist)) {
    throw new Error(
      `[build-ristretto] expected transpile output at ${dist}, nothing written`,
    );
  }
  const main = join(dist, "runtime.core.wasm");
  if (!existsSync(main)) {
    throw new Error(
      `[build-ristretto] transpile did not produce runtime.core.wasm at ${main}`,
    );
  }
  const mb = (statSync(main).size / 1024 / 1024).toFixed(1);
  log.info(
    `[build-ristretto] done in ${((Date.now() - t0) / 1000).toFixed(1)}s - runtime.core.wasm = ${mb} MB`,
  );
}
