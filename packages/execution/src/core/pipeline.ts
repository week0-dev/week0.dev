// One-shot compile+run. Rebuilds the whole session (teavm instance,
// ristretto instance, WASIShim, JDK preopen) on every invocation - the
// behaviour the pipeline shipped with before createSession() existed.
// Prefer createSession() + session.run() for anything that calls more
// than once; it amortises the per-init cost.

import { createSession } from "./session";
import type {
  PipelineHooks,
  PipelineInput,
  PipelineResult,
  Providers,
  Timing,
} from "./types";

export async function compileAndRun(
  input: PipelineInput,
  providers: Providers,
  hooks?: PipelineHooks,
): Promise<PipelineResult> {
  const totalStart =
    typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now()
      : 0;

  // Both createSession and session.run emit sub-phase timings. The
  // inner "total" fired by session.run would duplicate ours - swallow
  // it so the caller sees exactly one total covering init + run.
  const forwardTiming = (t: Timing) => {
    if (t.phase !== "total") hooks?.onTiming?.(t);
  };
  const sessionHooks: PipelineHooks = {
    onPhase: hooks?.onPhase,
    onLog: hooks?.onLog,
    onTiming: forwardTiming,
    onClasslibNames: hooks?.onClasslibNames,
    onClasslibEntries: hooks?.onClasslibEntries,
  };

  hooks?.onPhase?.("fetching-deps");
  const session = await createSession({ providers, hooks: sessionHooks });
  hooks?.onPhase?.("deps-ready");

  try {
    return await session.run(input, sessionHooks);
  } finally {
    session.dispose();

    if (
      typeof performance !== "undefined" &&
      typeof performance.now === "function"
    ) {
      hooks?.onTiming?.({
        phase: "total",
        ms: performance.now() - totalStart,
      });
    }
  }
}
