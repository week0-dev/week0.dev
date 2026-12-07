// Thin UI driver. Spawns the shared execution worker and routes events
// into the DOM. No wasm is touched on this thread — that's the point:
// while the worker is pinned in runtime.run(), this thread keeps
// painting, so System.out.println appears line-by-line and the
// profile is clean of main-thread noise.

import type {
  ExecutionEvent,
  ExecutionRequest,
  Timing,
  TimingPhase,
} from "@week0/execution";

const worker = new Worker(new URL("./profiler.worker.ts", import.meta.url), {
  type: "module",
});

const srcEl = document.getElementById("src") as HTMLTextAreaElement;
const runBtn = document.getElementById("run") as HTMLButtonElement;
const resetBtn = document.getElementById("reset") as HTMLButtonElement;
const stopBtn = document.getElementById("stop") as HTMLButtonElement;
const statusEl = document.getElementById("status") as HTMLSpanElement;
const timingsEl = document.getElementById("timings") as HTMLDivElement;
const logEl = document.getElementById("log") as HTMLDivElement;
const sessionInfoEl = document.getElementById(
  "session-info",
) as HTMLSpanElement;
const memoryInfoEl = document.getElementById("memory-info") as HTMLSpanElement;

const PHASE_ORDER: TimingPhase[] = [
  "jdk-fetch",
  "teavm-wasm-load",
  "teavm-sdk-load",
  "teavm-instantiate",
  "teavm-compile",
  "ristretto-cores-fetch",
  "ristretto-instantiate",
  "vm-run",
  "total",
];

const INIT_PHASES: Set<TimingPhase> = new Set([
  "jdk-fetch",
  "teavm-wasm-load",
  "teavm-sdk-load",
  "teavm-instantiate",
  "ristretto-cores-fetch",
  "ristretto-instantiate",
]);

type RunRecord = {
  n: number;
  mode: "cold" | "warm";
  timings: Map<TimingPhase, number>;
};

const runs: RunRecord[] = [];
let runCounter = 0;
let currentRun: RunRecord | null = null;
// Session state as the worker reports it. We can't observe the
// worker's internal Session; instead we track it indirectly:
// "cold" after a Reset (or at startup); "warm" once we've seen a
// successful run; "initializing" while deps are being fetched.
let sessionState: "cold" | "initializing" | "warm" = "cold";

function setStatus(
  text: string,
  kind: "idle" | "ok" | "error" | "work" = "idle",
) {
  statusEl.textContent = text;
  statusEl.className = `status ${kind === "idle" || kind === "work" ? "" : kind}`;
}

function updateSessionInfo() {
  sessionInfoEl.textContent = `session: ${sessionState}`;
}

function appendLog(line: string) {
  logEl.textContent += line + "\n";
  logEl.scrollTop = logEl.scrollHeight;
}

function renderTimings(): void {
  if (runs.length === 0 && !currentRun) {
    timingsEl.innerHTML = `<em class="hint">run to see per-phase ms</em>`;
    return;
  }

  const allRuns = currentRun ? [...runs, currentRun] : runs;
  const columns = [...allRuns].reverse();
  const header = [
    '<th class="num">phase</th>',
    ...columns.map(
      (r) => `<th class="num">#${r.n} <span class="tag">${r.mode}</span></th>`,
    ),
  ].join("");

  const rows = PHASE_ORDER.map((phase) => {
    const cells = columns
      .map((r) => {
        const v = r.timings.get(phase);
        if (v === undefined) return `<td class="num muted">—</td>`;
        return `<td class="num">${v.toFixed(1)}</td>`;
      })
      .join("");
    const cls = phase === "total" ? "total" : "";
    return `<tr class="${cls}"><td>${phase}</td>${cells}</tr>`;
  }).join("");

  timingsEl.innerHTML = `
    <table>
      <thead><tr>${header}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="hint" style="margin-top:6px">
      performance.mark entries: <code>lr:exec:*</code> — see them in
      DevTools Performance → Markers. "Reset" drops the session so the
      next run is cold.
    </div>
  `;
}

function finishCurrentRun() {
  if (!currentRun) return;
  runs.push(currentRun);
  currentRun = null;
  renderTimings();
}

function handleEvent(event: ExecutionEvent) {
  switch (event.type) {
    case "phase": {
      setStatus(event.phase, "work");
      if (event.phase === "fetching-deps") {
        sessionState = "initializing";
        updateSessionInfo();
      }
      break;
    }
    case "deps-ready": {
      sessionState = "warm";
      updateSessionInfo();
      break;
    }
    case "deps-progress": {
      // Tiny "..." indicator; keep the real timing in the table.
      if (event.total === null) {
        setStatus(`fetching deps…`, "work");
      } else if (event.received > 0 && event.received >= event.total) {
        setStatus(`unpacking deps…`, "work");
      } else {
        const pct = event.total
          ? Math.round((event.received / event.total) * 100)
          : 0;
        setStatus(`deps ${pct}%`, "work");
      }
      break;
    }
    case "log": {
      appendLog(event.message);
      break;
    }
    case "memory": {
      const mb = (event.bytes / (1024 * 1024)).toFixed(1);
      memoryInfoEl.textContent = `wasm heap: ${mb} MB`;
      break;
    }
    case "stopped": {
      setStatus("stopped", "error");
      finishCurrentRun();
      runBtn.disabled = false;
      resetBtn.disabled = false;
      stopBtn.disabled = true;
      break;
    }
    case "diagnostics": {
      for (const d of event.diagnostics) {
        appendLog(
          `${d.fileName}:${d.lineNumber}${d.columnNumber ? ":" + d.columnNumber : ""} ${d.severity}: ${d.message}`,
        );
      }
      break;
    }
    case "timing": {
      if (!currentRun) return;
      currentRun.timings.set(event.timing.phase, event.timing.ms);
      // Init-phase timings only arrive on cold runs; use their
      // presence to decide the run's mode.
      if (currentRun.mode === "warm" && INIT_PHASES.has(event.timing.phase)) {
        currentRun.mode = "cold";
      }
      renderTimings();
      break;
    }
    case "done": {
      setStatus(`ok · ${event.mainClass ?? ""}`.trim(), "ok");
      finishCurrentRun();
      runBtn.disabled = false;
      resetBtn.disabled = false;
      stopBtn.disabled = true;
      break;
    }
    case "error": {
      setStatus(`error · stage=${event.stage}`, "error");
      appendLog(`\n--- error ---`);
      appendLog(event.message);
      if (event.failure) {
        appendLog(
          `reason=${event.failure.reason} elapsedMs=${event.failure.elapsedMs.toFixed(0)}`,
        );
        if (event.failure.trap) {
          appendLog(
            `trap: ${event.failure.trap.name}: ${event.failure.trap.message}`,
          );
          if (event.failure.trap.stack) appendLog(event.failure.trap.stack);
        } else if (event.failure.stack) {
          appendLog(event.failure.stack);
        }
      }
      finishCurrentRun();
      runBtn.disabled = false;
      resetBtn.disabled = false;
      stopBtn.disabled = true;
      // wasm-trap also means the worker dropped its session.
      if (event.stage === "run" && event.failure?.reason === "wasm-trap") {
        sessionState = "cold";
        updateSessionInfo();
      } else if (event.stage === "fetch-deps") {
        sessionState = "cold";
        updateSessionInfo();
      }
      break;
    }
  }
}

worker.addEventListener("message", (e: MessageEvent<ExecutionEvent>) => {
  handleEvent(e.data);
});

function run() {
  runBtn.disabled = true;
  resetBtn.disabled = true;
  stopBtn.disabled = false;
  memoryInfoEl.textContent = "";
  logEl.textContent = "";
  setStatus("running…", "work");
  runCounter += 1;
  // Default optimistic guess: warm. Flipped to cold in-place when
  // init-phase timings arrive for this run.
  currentRun = {
    n: runCounter,
    mode: sessionState === "warm" ? "warm" : "cold",
    timings: new Map(),
  };
  renderTimings();
  const req: ExecutionRequest = {
    type: "run",
    files: { "Main.java": srcEl.value },
    activeFile: "Main.java",
  };
  worker.postMessage(req);
}

function reset() {
  worker.postMessage({ type: "reset" } satisfies ExecutionRequest);
  sessionState = "cold";
  updateSessionInfo();
  setStatus("reset — next run is cold", "idle");
}

function stop() {
  worker.postMessage({ type: "stop" } satisfies ExecutionRequest);
  stopBtn.disabled = true;
}

runBtn.addEventListener("click", run);
resetBtn.addEventListener("click", reset);
stopBtn.addEventListener("click", stop);
srcEl.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    run();
  }
});

updateSessionInfo();
renderTimings();
