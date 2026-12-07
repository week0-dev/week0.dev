// Best-effort classification of a run-stage failure. These regexes
// cover the shapes we see from wasm RuntimeErrors (both pre-JSPI
// traps and post-JSPI promise rejections), from jco-wrapped
// ComponentErrors, and from Java-side exceptions that bubble up as
// plain strings. If none match we return "unknown" so the caller
// still sees the raw message.

import type { RunFailureReason } from "./types";

export const OOM_PATTERNS = [
  /out of bounds memory access/i,
  /memory access out of bounds/i,
  /memory\.grow/i,
  /allocation failed/i,
  /allocator ran out of memory/i,
  /cannot enlarge memory/i,
  /OutOfMemoryError/i,
  /Java heap space/i,
  /maximum memory size exceeded/i,
];

export function classifyRunFailure(
  err: unknown,
  trap: { name: string; message: string; stack?: string } | undefined,
): RunFailureReason {
  const candidateMessages: string[] = [];
  if (trap) candidateMessages.push(trap.message, trap.name);
  if (err instanceof Error) candidateMessages.push(err.message, err.name);
  else if (err !== undefined) candidateMessages.push(String(err));

  for (const msg of candidateMessages) {
    if (OOM_PATTERNS.some((p) => p.test(msg))) return "likely-oom";
  }

  if (trap) return "wasm-trap";
  if (
    typeof WebAssembly !== "undefined" &&
    err instanceof (WebAssembly.RuntimeError as unknown as { new (): Error })
  ) {
    return "wasm-trap";
  }
  if (err instanceof Error) return "runtime-error";
  return "unknown";
}
