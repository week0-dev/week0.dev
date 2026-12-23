#!/usr/bin/env tsx
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { transpileBytes } from "@bytecodealliance/jco-transpile";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// packages/webassembly/runtime → repo root
const repoRoot = resolve(pkg, "..", "..", "..");
const wasmPath = join(
  repoRoot,
  "target",
  "wasm32-wasip2",
  "release",
  "runtime.wasm",
);
const dist = join(pkg, "dist");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const { files } = await transpileBytes(readFileSync(wasmPath), {
  name: "runtime",
  instantiation: "async",
  // JSPI (JavaScript Promise Integration) - lets our sync-looking wasm
  // imports actually await host Promises. Required for Thread.sleep,
  // Object.wait(timeout), and any blocking WASI I/O; without it host
  // promises are discarded and the guest returns immediately.
  // Supported in Chrome 137+ and current Firefox.
  asyncMode: "jspi",
  // `asyncWasiImports: true` enables jco's bundled list, which covers
  // the critical `wasi:io/poll#[method]pollable.block` import that
  // Rust's std::thread::sleep lands on via subscribe-duration.
  asyncWasiImports: true,
  // Our one export that internally invokes a blocking import. jco
  // threads the suspension up through here so the JS caller sees a
  // single Promise it can await.
  asyncExports: ["run"],
  // Mark our custom host imports that may need to await a JS
  // Promise before returning. `read-stdin` suspends the guest while
  // the host waits for the user to type in the Input panel -
  // without this, jco bakes in a sync call and discards the Promise.
  asyncImports: ["learnrobotics:runtime/host#read-stdin"],
  wasiShim: true,
  nodejsCompat: false,
  base64Cutoff: 0,
  emitTypescriptDeclarations: true,
});

for (const [name, bytes] of Object.entries(files)) {
  const out = join(dist, name);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, bytes);
}

// Emit a manifest of the wasm core module names so consumers don't
// have to hard-code `runtime.core.wasm` / `runtime.core2.wasm` / ...
// - jco may change the count on dep bumps (and emits auxiliary wasm
// like `runtime.conditional-host-import-*.wasm` when asyncImports is
// set) and we want a loud build error, not a silent `unknown core
// module` at instantiate time. Shipped as both a .js (frozen array
// default export) and .d.ts so plain TS consumers pick it up without
// `resolveJsonModule`.
const coreNames = Object.keys(files)
  .filter((name) => name.endsWith(".wasm"))
  .sort();
if (coreNames.length === 0) {
  throw new Error("transpile emitted no .wasm modules - build is broken");
}
writeFileSync(
  join(dist, "cores.js"),
  `export const CORES = Object.freeze(${JSON.stringify(coreNames)});\nexport default CORES;\n`,
);
writeFileSync(
  join(dist, "cores.d.ts"),
  `export declare const CORES: readonly string[];\nexport default CORES;\n`,
);
console.log(
  `Transpiled runtime component to ${dist} (${coreNames.length} cores: ${coreNames.join(", ")})`,
);
