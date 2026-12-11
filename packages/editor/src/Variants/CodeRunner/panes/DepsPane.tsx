import { For, Show } from "solid-js";
import { useCodeRunner } from "../code-runner-store";
import type { TimingPhase } from "../protocol";

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / 1024 / 1024).toFixed(2)} MiB`;
}

function formatMs(ms: number): string {
  if (ms < 1) return `${ms.toFixed(2)} ms`;
  if (ms < 1000) return `${ms.toFixed(1)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

// Deps-stage timings, in the order they complete during a cold start.
const DEPS_PHASES: readonly { key: TimingPhase; label: string }[] = [
  { key: "jdk-fetch", label: "jdk fetch" },
  { key: "teavm-wasm-load", label: "teavm wasm load" },
  { key: "teavm-sdk-load", label: "teavm sdk load" },
  { key: "teavm-instantiate", label: "teavm instantiate" },
  { key: "ristretto-cores-fetch", label: "ristretto cores fetch" },
  { key: "ristretto-instantiate", label: "ristretto instantiate" },
];

export function DepsPane() {
  const store = useCodeRunner();
  const progress = () => store.depsProgress();
  const percent = () => {
    const p = progress();
    if (!p || p.total == null || p.total === 0) return null;
    return Math.min(100, Math.round((p.received / p.total) * 100));
  };
  const timings = () => store.timings();
  const hasAnyTiming = () =>
    DEPS_PHASES.some(({ key }) => timings()[key] != null);

  // Layout isolation: outer div is a plain `relative` box with
  // `h-full w-full` so it sizes exactly to its slot — no intrinsic
  // growth possible. The scrollable content is `absolute inset-0`
  // underneath, so its min-content width can't leak into flex-sizing
  // calculations further up. `min-w-0` alone wasn't enough; some
  // ancestor's intrinsic-size resolver was still picking up the
  // nowrap text width and refusing to shrink the panel below it.
  return (
    <div class="relative h-full w-full">
      <div class="absolute inset-0 flex flex-col gap-3 overflow-auto whitespace-nowrap p-3 font-mono text-xs">
        <Show when={store.bundleState() === "ready" && !progress()}>
          <div class="text-foreground-muted">Dependencies ready.</div>
        </Show>

        <Show when={store.bundleState() === "fetching" || progress()}>
          <div class="flex flex-col gap-2">
            <div class="flex items-center justify-between text-foreground-subtle">
              <span>
                {store.bundleState() === "ready"
                  ? "Ready"
                  : "Downloading dependencies…"}
              </span>
              <Show when={progress()}>
                <span>
                  {formatBytes(progress()!.received)}
                  <Show when={progress()!.total != null}>
                    {" "}
                    / {formatBytes(progress()!.total!)}
                  </Show>
                </span>
              </Show>
            </div>
            <div class="h-2 overflow-hidden rounded bg-background-offset">
              <Show
                when={percent() !== null}
                fallback={
                  <div class="h-full w-1/3 animate-pulse rounded bg-primary" />
                }
              >
                <div
                  class="h-full rounded bg-primary transition-all"
                  style={{ width: `${percent()}%` }}
                />
              </Show>
            </div>
          </div>
        </Show>

        <Show when={store.bundleState() === "failed"}>
          <div class="flex flex-col gap-2">
            <div class="text-diagnostic-error">Dependency download failed.</div>
            <button
              type="button"
              onClick={store.retryDeps}
              class="self-start rounded bg-primary px-3 py-1 text-background hover:opacity-80"
            >
              Retry
            </button>
          </div>
        </Show>

        <Show when={hasAnyTiming()}>
          <div class="flex flex-col gap-0.5 text-foreground-subtle">
            <div class="text-foreground-muted">init timings</div>
            <For each={DEPS_PHASES}>
              {({ key, label }) => (
                <Show when={timings()[key] != null}>
                  <div class="flex justify-between">
                    <span>{label}</span>
                    <span>{formatMs(timings()[key]!)}</span>
                  </div>
                </Show>
              )}
            </For>
          </div>
        </Show>

        <Show
          when={
            store.bundleState() === "unknown" &&
            !progress() &&
            store.runState() === "idle"
          }
        >
          <div class="text-foreground-muted">Dependencies not loaded yet.</div>
        </Show>
      </div>
    </div>
  );
}
