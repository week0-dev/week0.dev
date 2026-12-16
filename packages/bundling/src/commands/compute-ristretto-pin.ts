// Derive a stable RUNTIME_PIN from the current jco transpile output.
// The pin is a short sha256 of the concatenation (in sorted filename
// order) of every file under packages/webassembly/runtime/dist/.
// Mixing in the JS shim + types means a jco version bump invalidates
// the pin too, not just a change to the cargo wasm — if upstream jco
// changes the runtime.js, the same R2 pin must track that so stage-
// ristretto pulls fresh bytes.
//
// With --write, rewrites the RUNTIME_PIN constant in pins.ts so the
// author can commit it alongside their code change. Without --write,
// prints the pin and exits — used by `verify-ristretto-pin` and by
// humans who want to diff before committing.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pkgRoot, runtimeDistDir } from "../paths.ts";

const PIN_PREFIX = "runtime-";
const PIN_HASH_LENGTH = 12;

export function computePinFromDist(): string {
  const dist = runtimeDistDir();
  if (!existsSync(dist)) {
    throw new Error(
      `compute-ristretto-pin: ${dist} doesn't exist — run \`build-ristretto\` first.`,
    );
  }
  const names = readdirSync(dist, { withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => d.name)
    .sort();
  if (names.length === 0) {
    throw new Error(
      `compute-ristretto-pin: ${dist} is empty — nothing to hash.`,
    );
  }
  const hash = createHash("sha256");
  for (const name of names) {
    // Include filename in the hash so renames (even with identical
    // bytes) produce a different pin.
    hash.update(name);
    hash.update("\0");
    hash.update(readFileSync(join(dist, name)));
    hash.update("\0");
  }
  return `${PIN_PREFIX}${hash.digest("hex").slice(0, PIN_HASH_LENGTH)}`;
}

function pinsFilePath(): string {
  return join(pkgRoot(), "src", "pins.ts");
}

export function readCommittedPin(): string {
  const src = readFileSync(pinsFilePath(), "utf8");
  const m = src.match(/export const RUNTIME_PIN = "([^"]+)";/);
  if (!m) {
    throw new Error(
      `Could not find RUNTIME_PIN constant in ${pinsFilePath()}.`,
    );
  }
  return m[1]!;
}

function writeCommittedPin(pin: string): void {
  const path = pinsFilePath();
  const src = readFileSync(path, "utf8");
  const updated = src.replace(
    /export const RUNTIME_PIN = "[^"]+";/,
    `export const RUNTIME_PIN = ${JSON.stringify(pin)};`,
  );
  if (updated === src) {
    throw new Error(
      `Could not rewrite RUNTIME_PIN in ${path} — pattern mismatch.`,
    );
  }
  writeFileSync(path, updated);
}

export async function computeRistrettoPin(): Promise<void> {
  const write = process.argv.includes("--write");
  const computed = computePinFromDist();
  const committed = readCommittedPin();

  console.log(`computed:  ${computed}`);
  console.log(`committed: ${committed}`);

  if (write) {
    if (computed === committed) {
      console.log(`already up to date — no change`);
      return;
    }
    writeCommittedPin(computed);
    console.log(`→ wrote ${computed} to pins.ts`);
  }
}
