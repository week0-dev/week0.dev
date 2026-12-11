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

// Timing phases surfaced in the Compile pane — per-run work, not deps init.
// Deps-stage timings (jdk-fetch, teavm-* load/instantiate, ristretto-*) live
// in the Deps pane instead.
const COMPILE_PHASES: readonly { key: TimingPhase; label: string }[] = [
  { key: "teavm-compile", label: "teavm compile" },
  { key: "vm-run", label: "vm run" },
  { key: "total", label: "total" },
];

const PHASE_LABEL: Record<string, string> = {
  "fetching-deps": "Fetching dependencies…",
  "deps-ready": "Dependencies ready.",
  compiling: "Compiling…",
  running: "Running…",
};

export function CompilePane() {
  const store = useCodeRunner();
  const timings = () => store.timings();
  const hasAnyTiming = () =>
    COMPILE_PHASES.some(({ key }) => timings()[key] != null);
  const hasContent = () =>
    store.compileError() !== null ||
    store.diagnostics().length > 0 ||
    store.runFailure() !== null ||
    hasAnyTiming() ||
    store.runState() !== "idle" ||
    store.memoryPeakBytes() != null;

  const phaseLabel = () => {
    const rs = store.runState();
    if (rs === "compiling") return PHASE_LABEL.compiling;
    if (rs === "running") return PHASE_LABEL.running;
    const pp = store.pipelinePhase();
    if (pp && PHASE_LABEL[pp]) return PHASE_LABEL[pp];
    return null;
  };

  // Outer: sized exactly by slot. Inner: `absolute inset-0 overflow-
  // auto` so wide diagnostic lines scroll inside the pane instead of
  // pushing the pane's intrinsic width out through the workbench.
  return (
    <div class="relative h-full w-full">
      <div class="absolute inset-0 overflow-auto p-3 font-mono text-xs">
        <Show
          when={hasContent()}
          fallback={
            <div class="text-foreground-muted">No compile output yet.</div>
          }
        >
          <Show when={phaseLabel()}>
            {(label) => (
              <div class="mb-2 flex items-center gap-2 text-foreground-subtle">
                <span>{label()}</span>
                <Show when={store.runElapsedSeconds() > 0}>
                  <span class="text-foreground-muted">
                    · {store.runElapsedSeconds()}s
                  </span>
                </Show>
              </div>
            )}
          </Show>

          <Show when={store.compileError()}>
            <pre class="mb-2 whitespace-pre-wrap text-diagnostic-error">
              {store.compileError()}
            </pre>
          </Show>

          <Show when={store.diagnostics().length > 0}>
            <ul class="mb-2 flex flex-col gap-1">
              <For each={store.diagnostics()}>
                {(d) => (
                  <li
                    classList={{
                      "text-diagnostic-error": d.severity === "error",
                      "text-diagnostic-warning": d.severity === "warning",
                      "text-foreground-muted": d.severity === "other",
                    }}
                  >
                    {d.fileName}:{d.lineNumber}
                    {d.columnNumber ? `:${d.columnNumber}` : ""} {d.severity}:{" "}
                    {d.message}
                  </li>
                )}
              </For>
            </ul>
          </Show>

          <Show when={store.runFailure()}>
            {(failure) => (
              <div class="mb-2 flex flex-col gap-1 border-l-2 border-diagnostic-error pl-2 text-diagnostic-error">
                <div>
                  run failure: {failure().reason} ·{" "}
                  {formatMs(failure().elapsedMs)}
                </div>
                <div class="whitespace-pre-wrap">{failure().message}</div>
                <Show when={failure().memoryBytes}>
                  {(bytes) => (
                    <div class="text-foreground-muted">
                      memory at trap: {formatBytes(bytes())}
                    </div>
                  )}
                </Show>
                <Show when={failure().trap}>
                  {(trap) => (
                    <details class="text-foreground-muted">
                      <summary class="cursor-pointer">
                        trap: {trap().name}
                      </summary>
                      <pre class="mt-1 whitespace-pre-wrap">
                        {trap().message}
                        {trap().stack ? "\n\n" + trap().stack : ""}
                      </pre>
                    </details>
                  )}
                </Show>
                <Show when={failure().stack}>
                  {(stack) => (
                    <details class="text-foreground-muted">
                      <summary class="cursor-pointer">stack</summary>
                      <pre class="mt-1 whitespace-pre-wrap">{stack()}</pre>
                    </details>
                  )}
                </Show>
              </div>
            )}
          </Show>

          <Show when={hasAnyTiming()}>
            <div class="mb-2 flex flex-col gap-0.5 text-foreground-subtle">
              <div class="text-foreground-muted">timings</div>
              <For each={COMPILE_PHASES}>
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

          <Show when={store.memoryPeakBytes() != null}>
            <div class="flex flex-col gap-0.5 text-foreground-subtle">
              <div class="text-foreground-muted">wasm memory</div>
              <Show when={store.memoryBytes() != null}>
                <div class="flex justify-between">
                  <span>current</span>
                  <span>{formatBytes(store.memoryBytes()!)}</span>
                </div>
              </Show>
              <div class="flex justify-between">
                <span>peak</span>
                <span>{formatBytes(store.memoryPeakBytes()!)}</span>
              </div>
            </div>
          </Show>
        </Show>
      </div>
    </div>
  );
}
