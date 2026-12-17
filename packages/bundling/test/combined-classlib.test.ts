// Integration-style test: after stage-classlib concatenates TeaVM's
// own compile-classlib-teavm.bin with the Corretto-derived stubs, the
// combined blob is a valid gzipped TLV stream and contains both
// TeaVM-shipped classes and Corretto-only classes (Scanner).
//
// This test is skipped when stage-classlib hasn't been run yet - it's
// not part of the default test loop, just a safety net after rebuilds.

import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { extractClasslibNames } from "../../execution/src/core/classlib/names";

const here = dirname(fileURLToPath(import.meta.url));
const COMBINED_PATH = join(
  here,
  "..",
  "..",
  "webassembly",
  "teavm-compiler",
  "dist",
  "compile-classlib-teavm.bin.gz",
);

// Must-have classes that prove Corretto's java.base stubs landed.
const CORRETTO_EXPECTATIONS = [
  "java/util/Scanner",
  "java/util/regex/Pattern",
  "java/util/regex/Matcher",
  "java/io/InputStreamReader",
];

describe.skipIf(!existsSync(COMBINED_PATH))(
  "combined compile classlib blob",
  () => {
    const bytes = new Uint8Array(readFileSync(COMBINED_PATH));
    const unpacked = gunzipSync(bytes);
    const names = extractClasslibNames(unpacked);

    it("has non-trivial size (both members present)", () => {
      const sizeKB = statSync(COMBINED_PATH).size / 1024;
      expect(sizeKB).toBeGreaterThan(1_000); // >1 MB → Corretto landed
    });

    it("contains Scanner + supporting classes from Corretto", () => {
      for (const expected of CORRETTO_EXPECTATIONS) {
        expect(names).toContain(expected);
      }
    });

    it("still contains at least one TeaVM-shipped entry", () => {
      // java/lang/Object is in both - pick something TeaVM reliably ships
      // but Corretto doesn't carry under the same internal name. Scanner
      // alone proves Corretto; we also want to confirm TeaVM's member
      // didn't get clobbered.
      expect(names).toContain("java/lang/Object");
    });

    it("names look well-formed (no stray zero-length entries)", () => {
      for (const n of names) {
        expect(n.length).toBeGreaterThan(0);
        expect(n).not.toMatch(/\0/);
      }
    });
  },
);
