// Timing helpers for compileAndRun. Each wraps a work unit, emits the
// elapsed ms via `onTiming`, and (when the host supports it) records a
// performance.mark + performance.measure so the browser's Performance
// tab shows the phases next to wasm frames. That's the Firefox-wasm-
// profiler bridge: open DevTools → Performance → start recording →
// click Run → stop. The "compile:*" measures line up with the wasm
// execution the profiler attributes to ristretto/teavm.

import type { PipelineHooks, Timing, TimingPhase } from "./types";

const MARK_PREFIX = "lr:exec:";

const perfAvailable = (): boolean =>
  typeof performance !== "undefined" && typeof performance.now === "function";

const markAvailable = (): boolean =>
  perfAvailable() &&
  typeof (performance as unknown as { mark?: unknown }).mark === "function" &&
  typeof (performance as unknown as { measure?: unknown }).measure ===
    "function";

function emit(hooks: PipelineHooks | undefined, timing: Timing): void {
  hooks?.onTiming?.(timing);
}

function recordMeasure(phase: TimingPhase, startMark: string): void {
  if (!markAvailable()) return;
  try {
    const endMark = `${MARK_PREFIX}${phase}:end:${Math.random()}`;
    performance.mark(endMark);
    performance.measure(`${MARK_PREFIX}${phase}`, startMark, endMark);
    // Don't leave marks lying around — the profiler captures measures, not
    // the orphaned marks themselves.
    performance.clearMarks(startMark);
    performance.clearMarks(endMark);
  } catch {
    // Some hosts (older browsers, test envs) throw if marks are missing.
    // Measures are best-effort instrumentation; never let them break a run.
  }
}

export async function withTiming<T>(
  hooks: PipelineHooks | undefined,
  phase: TimingPhase,
  fn: () => Promise<T>,
): Promise<T> {
  if (!perfAvailable()) return fn();
  const startMark = `${MARK_PREFIX}${phase}:start:${Math.random()}`;
  if (markAvailable()) {
    try {
      performance.mark(startMark);
    } catch {
      /* ignore */
    }
  }
  const t0 = performance.now();
  try {
    return await fn();
  } finally {
    const ms = performance.now() - t0;
    emit(hooks, { phase, ms });
    recordMeasure(phase, startMark);
  }
}

export function withTimingSync<T>(
  hooks: PipelineHooks | undefined,
  phase: TimingPhase,
  fn: () => T,
): T {
  if (!perfAvailable()) return fn();
  const startMark = `${MARK_PREFIX}${phase}:start:${Math.random()}`;
  if (markAvailable()) {
    try {
      performance.mark(startMark);
    } catch {
      /* ignore */
    }
  }
  const t0 = performance.now();
  try {
    return fn();
  } finally {
    const ms = performance.now() - t0;
    emit(hooks, { phase, ms });
    recordMeasure(phase, startMark);
  }
}
