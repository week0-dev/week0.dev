// Fail non-zero if the committed RUNTIME_PIN in pins.ts disagrees with
// the sha256 derived from the current packages/webassembly/runtime/dist/.
// Runs in the ristretto bundles.yml shard immediately after
// `build-ristretto` to catch "forgot to re-run compute-ristretto-pin
// --write before committing" — without this check the upload would
// still succeed (writing under the new content-hash key) but the
// committed pin would point at a stale key, deploying stale wasm.

import {
  computePinFromDist,
  readCommittedPin,
} from "./compute-ristretto-pin.ts";

export async function verifyRistrettoPin(): Promise<void> {
  const computed = computePinFromDist();
  const committed = readCommittedPin();
  if (computed === committed) {
    console.log(`verify-ristretto-pin: OK (${committed})`);
    return;
  }
  throw new Error(
    [
      `verify-ristretto-pin: committed RUNTIME_PIN does not match current build output.`,
      `  committed: ${committed}`,
      `  computed:  ${computed}`,
      ``,
      `  Run \`pnpm tsx packages/bundling/bin/cli.ts compute-ristretto-pin --write\``,
      `  locally, then commit the updated pins.ts alongside your crates/runtime change.`,
    ].join("\n"),
  );
}
