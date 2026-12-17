import {
  createContext,
  createEffect,
  createSignal,
  on,
  onCleanup,
  onMount,
  useContext,
  type Accessor,
  type JSX,
} from "solid-js";
import type { VFS } from "@week0/vfs";
import { createVFSStore } from "@week0/vfs-solid";
import type {
  Diagnostic,
  PipelinePhase,
  RunEvent,
  RunFailureDetails,
  RunRequest,
  Timing,
  TimingPhase,
} from "./protocol";
import { createSymbolStore, type SymbolStore } from "../../symbols";
import { extractUserSymbols } from "../../symbols/parseSource";

export type ConsoleTab = "stdout" | "compile" | "deps";
export type BundleState = "unknown" | "fetching" | "ready" | "failed";
export type RunState = "idle" | "compiling" | "running";

export type CodeRunnerStarter = {
  files: Record<string, string>;
  activeFile: string;
};

export type CodeRunnerStore = {
  /** Underlying virtual filesystem. Prefer this for new code; the file
   * methods below are kept for existing panes and will forward here. */
  vfs: VFS;
  files: Accessor<Record<string, string>>;
  activeFile: Accessor<string>;
  setActiveFile: (path: string) => void;
  setFileContent: (path: string, content: string) => void;
  /** Remove a path from the virtual FS. If the removed path was the active
   * file, caller is responsible for choosing the next active path. */
  deleteFile: (path: string) => void;
  /** Move a file's content to a new path and drop the old key. No-op if the
   * source doesn't exist or the destination already does. */
  renameFile: (oldPath: string, newPath: string) => void;
  /** Convenience: current file's content. */
  source: Accessor<string>;
  /** Convenience: write to activeFile. */
  setSource: (s: string) => void;

  stdout: Accessor<string>;
  diagnostics: Accessor<Diagnostic[]>;
  compileError: Accessor<string | null>;
  depsProgress: Accessor<{ received: number; total: number | null } | null>;

  bundleState: Accessor<BundleState>;
  runState: Accessor<RunState>;
  /** Seconds since the current run started. 0 when idle. */
  runElapsedSeconds: Accessor<number>;
  /** Fine-grained pipeline phase from the worker - null before first run. */
  pipelinePhase: Accessor<PipelinePhase | null>;
  /** All timing samples observed this session, keyed by the latest value for
   * each phase (later samples overwrite earlier ones). */
  timings: Accessor<Partial<Record<TimingPhase, number>>>;
  /** Latest wasm linear-memory sample in bytes; null when idle or when the
   * runtime doesn't export memory. */
  memoryBytes: Accessor<number | null>;
  /** Highest memory sample observed during the current run. */
  memoryPeakBytes: Accessor<number | null>;
  /** Failure details from the last error event with stage="run". */
  runFailure: Accessor<RunFailureDetails | null>;

  activeConsoleTab: Accessor<ConsoleTab>;
  setActiveConsoleTab: (id: ConsoleTab) => void;
  tabBadges: Accessor<Record<ConsoleTab, number>>;

  isBusy: Accessor<boolean>;
  onRun: () => void;
  onStop: () => void;
  retryDeps: () => void;

  /** True from the first `stdin-requested` event until the next Run. The
   * shell watches this to split a new "Input" tab off the Output stack. */
  stdinOpen: Accessor<boolean>;
  /** Lines the user has submitted to the running program so far. */
  stdinTranscript: Accessor<string[]>;
  /** True after the user (or the shell) sends EOF to the program. */
  stdinEof: Accessor<boolean>;
  /** Send one line (newline appended automatically) to the program's stdin. */
  submitStdin: (line: string) => void;
  /** Send EOF so `Scanner.hasNextLine()` can return false. */
  closeStdin: () => void;

  /** Per-session symbol index populated from classlib bundles + the
   *  last successful user compile. Feeds Monaco's completion + hover
   *  providers via `symbolStore` prop in Monaco.tsx. */
  symbolStore: SymbolStore;
  /** Lesson-declared anticipated imports (FQCNs). Monaco's completion
   *  provider reads this on every request and filters the dropdown to
   *  anticipated + already-imported + `java.lang.*` + user classes.
   *  Empty when the lesson doesn't declare any. */
  anticipatedImports: Accessor<readonly string[]>;

  /** Monaco's `tabFocusMode`: true when Ctrl+M has flipped Tab to move
   *  focus out of the editor instead of inserting a tab character.
   *  Mirrored from the active editor via `onTabFocusModeChange`. */
  tabFocusMode: Accessor<boolean>;
  setTabFocusMode: (enabled: boolean) => void;
};

const CodeRunnerContext = createContext<CodeRunnerStore>();

export function useCodeRunner(): CodeRunnerStore {
  const ctx = useContext(CodeRunnerContext);
  if (!ctx) throw new Error("useCodeRunner outside provider");
  return ctx;
}

export type CodeRunnerProviderProps = {
  starter: CodeRunnerStarter;
  /** When present, the store spawns a Java worker on mount and routes
   * Run/Stop through it. Variants that only need the vfs (e.g. Wire)
   * omit this prop - `onRun`/`onStop`/`retryDeps` become no-ops and the
   * `runState`/`bundleState`/`diagnostics` signals stay at their idle
   * defaults. */
  createWorker?: () => Worker;
  /** FQCNs the lesson expects the student to use. Threads straight
   *  through to Monaco's completion provider; see `anticipatedImports`
   *  on the store. */
  anticipatedImports?: readonly string[];
  children: JSX.Element;
};

export function CodeRunnerProvider(props: CodeRunnerProviderProps) {
  console.log("[CodeRunnerProvider] body", {
    starterFiles: Object.keys(props.starter.files ?? {}),
    activeFile: props.starter.activeFile,
  });
  if (typeof window !== "undefined") {
    // Grab every uncaught error / rejection so hydration mismatches,
    // Monaco import failures, etc. land somewhere visible.
    window.addEventListener(
      "error",
      (e) => {
        console.error("[window.error]", {
          message: e.message,
          filename: e.filename,
          lineno: e.lineno,
          colno: e.colno,
          error: e.error,
        });
      },
      { once: true },
    );
    window.addEventListener(
      "unhandledrejection",
      (e) => {
        console.error("[unhandledrejection]", {
          reason: e.reason,
          message:
            e.reason instanceof Error ? e.reason.message : String(e.reason),
          stack: e.reason instanceof Error ? e.reason.stack : undefined,
        });
      },
      { once: true },
    );
  }
  const {
    vfs,
    files,
    activeFile,
    setActiveFile,
    source,
    setSource,
    setFileContent,
    deleteFile,
    renameFile,
  } = createVFSStore({
    files: props.starter.files,
    activeFile: props.starter.activeFile,
  });
  const [stdout, setStdout] = createSignal("");
  const [diagnostics, setDiagnostics] = createSignal<Diagnostic[]>([]);
  const symbolStore = createSymbolStore();
  const [compileError, setCompileError] = createSignal<string | null>(null);
  const [depsProgress, setDepsProgress] = createSignal<{
    received: number;
    total: number | null;
  } | null>(null);
  const [bundleState, setBundleState] = createSignal<BundleState>("unknown");
  const [runState, setRunState] = createSignal<RunState>("idle");
  const [runElapsedSeconds, setRunElapsedSeconds] = createSignal(0);
  const [pipelinePhase, setPipelinePhase] = createSignal<PipelinePhase | null>(
    null,
  );
  const [timings, setTimings] = createSignal<
    Partial<Record<TimingPhase, number>>
  >({});
  const [memoryBytes, setMemoryBytes] = createSignal<number | null>(null);
  const [memoryPeakBytes, setMemoryPeakBytes] = createSignal<number | null>(
    null,
  );
  const [runFailure, setRunFailure] = createSignal<RunFailureDetails | null>(
    null,
  );
  const [tabFocusMode, setTabFocusMode] = createSignal(false);
  // Stdin state is per-run. `stdinOpen` flips to true on the first
  // `stdin-requested` event from the worker and back to false on each
  // new run; the shell watches it to split an Input panel off Output.
  const [stdinOpen, setStdinOpen] = createSignal(false);
  const [stdinTranscript, setStdinTranscript] = createSignal<string[]>([]);
  const [stdinEof, setStdinEof] = createSignal(false);
  let runStartedAt: number | null = null;
  let elapsedTimer: ReturnType<typeof setInterval> | null = null;

  function startElapsedTimer() {
    if (elapsedTimer) return;
    runStartedAt = Date.now();
    setRunElapsedSeconds(0);
    elapsedTimer = setInterval(() => {
      if (runStartedAt == null) return;
      setRunElapsedSeconds(Math.floor((Date.now() - runStartedAt) / 1000));
    }, 250);
  }

  function stopElapsedTimer() {
    if (elapsedTimer) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
    }
    runStartedAt = null;
    setRunElapsedSeconds(0);
  }
  const [activeConsoleTab, setActiveTabSignal] =
    createSignal<ConsoleTab>("stdout");
  const [tabBadges, setTabBadges] = createSignal<Record<ConsoleTab, number>>({
    stdout: 0,
    compile: 0,
    deps: 0,
  });

  // Once the user clicks a tab, auto-promote stops until the next Run.
  let stickyActive = false;
  let sawFirstLogThisRun = false;

  function autoPromote(id: ConsoleTab) {
    if (stickyActive) {
      if (activeConsoleTab() !== id) bumpBadge(id);
      return;
    }
    if (activeConsoleTab() !== id) setActiveTabSignal(id);
  }

  function bumpBadge(id: ConsoleTab) {
    setTabBadges((prev) => ({ ...prev, [id]: prev[id] + 1 }));
  }

  function setActiveConsoleTab(id: ConsoleTab) {
    stickyActive = true;
    setActiveTabSignal(id);
    setTabBadges((prev) => ({ ...prev, [id]: 0 }));
  }

  let worker: Worker | null = null;

  function ensureWorker(): Worker | null {
    if (worker) return worker;
    if (!props.createWorker) return null;
    const w = props.createWorker();
    w.addEventListener("message", (event: MessageEvent<RunEvent>) => {
      const msg = event.data;
      switch (msg.type) {
        case "phase":
          setPipelinePhase(msg.phase);
          if (msg.phase === "fetching-deps") {
            setBundleState("fetching");
            autoPromote("deps");
          } else if (msg.phase === "compiling") {
            setRunState("compiling");
            autoPromote("compile");
          } else if (msg.phase === "running") {
            setRunState("running");
            autoPromote("stdout");
          }
          break;
        case "deps-ready":
          setBundleState("ready");
          break;
        case "deps-progress":
          setDepsProgress({ received: msg.received, total: msg.total });
          break;
        case "log":
          setStdout((prev) => prev + msg.message + "\n");
          if (!sawFirstLogThisRun) {
            sawFirstLogThisRun = true;
            autoPromote("stdout");
          }
          break;
        case "diagnostics":
          setDiagnostics(msg.diagnostics);
          autoPromote("compile");
          break;
        case "timing":
          setTimings((prev) => ({
            ...prev,
            [msg.timing.phase]: msg.timing.ms,
          }));
          break;
        case "memory":
          setMemoryBytes(msg.bytes);
          setMemoryPeakBytes((prev) =>
            prev == null ? msg.bytes : Math.max(prev, msg.bytes),
          );
          break;
        case "error":
          if (msg.stage === "fetch-deps") {
            setBundleState("failed");
            autoPromote("deps");
          } else {
            setCompileError(msg.message);
            if (msg.stage === "run" && msg.failure) {
              setRunFailure(msg.failure);
            }
            autoPromote("compile");
          }
          setRunState("idle");
          stopElapsedTimer();
          break;
        case "done":
          setRunState("idle");
          stopElapsedTimer();
          break;
        case "stopped":
          // Response to onStop(): inner was terminated; outer kept
          // byte caches so the next Run is warm. UI returns to idle.
          setRunState("idle");
          stopElapsedTimer();
          break;
        case "stdin-requested":
          setStdinOpen(true);
          break;
        case "classlib-names":
          symbolStore.setClasslibNames(msg.classNames);
          break;
        case "classlib-entries":
          symbolStore.setClasslibEntries(msg.entries);
          break;
        case "compiled":
          symbolStore.setUserClassNames(msg.classNames);
          break;
      }
    });
    w.addEventListener("error", (event: ErrorEvent) => {
      setCompileError(event.message || "worker crashed");
      setRunState("idle");
      stopElapsedTimer();
      if (bundleState() === "fetching") setBundleState("failed");
    });
    worker = w;
    return w;
  }

  onMount(() => {
    // Worker-less mounts (e.g. Wire variant) skip the prefetch entirely.
    ensureWorker()?.postMessage({ type: "prefetch" } satisfies RunRequest);
  });

  // Debounced tree-sitter reparse of every .java file on edit. Feeds
  // the symbol store with full user-class metadata (kind, modifiers,
  // extends/implements, Javadoc) so autocomplete + hover reflect
  // newly-typed classes without waiting for a successful compile.
  // The compiled-event path still fires on Run; both share the "user"
  // layer and last-write-wins. In practice the parse-ahead version
  // overrides immediately after any edit.
  let parseTimer: ReturnType<typeof setTimeout> | null = null;
  let parseGen = 0;
  createEffect(
    on(files, (snapshot) => {
      if (parseTimer) clearTimeout(parseTimer);
      const gen = ++parseGen;
      parseTimer = setTimeout(async () => {
        try {
          const { classes, imports } = await extractUserSymbols(snapshot);
          // Drop if a newer edit queued another parse while this was
          // in flight - only the most recent snapshot wins.
          if (gen !== parseGen) return;
          symbolStore.setUserClassEntries(classes);
          symbolStore.setFileImports(imports);
        } catch (err) {
          console.warn("[symbols] user-source parse failed", err);
        }
      }, 200);
    }),
  );

  // Debounced compile-on-edit - fires teavm (fast, ~100-500ms) without
  // ristretto (slow, seconds). Diagnostics stream back as the existing
  // "diagnostics" event, which code-runner's bindJavaDiagnostics
  // translates into Monaco markers. Students see red squigglies as
  // they type, not only after clicking Run.
  //
  // Skip the compile fire while a run is in flight - session is
  // mutex'd on teavm's compiler object; inner will return `skipped`
  // anyway, but why bother asking.
  let compileTimer: ReturnType<typeof setTimeout> | null = null;
  createEffect(
    on(files, (snapshot) => {
      if (compileTimer) clearTimeout(compileTimer);
      compileTimer = setTimeout(() => {
        if (runState() !== "idle") return;
        if (bundleState() !== "ready") return;
        ensureWorker()?.postMessage({
          type: "compile",
          files: snapshot,
          activeFile: activeFile(),
        } satisfies RunRequest);
      }, 400);
    }),
  );

  onCleanup(() => {
    worker?.terminate();
    worker = null;
    stopElapsedTimer();
  });

  function isBusy() {
    return runState() !== "idle" || bundleState() === "fetching";
  }

  function onRun() {
    if (isBusy()) return;
    setStdout("");
    setCompileError(null);
    setDiagnostics([]);
    setRunFailure(null);
    setMemoryBytes(null);
    setMemoryPeakBytes(null);
    stickyActive = false;
    sawFirstLogThisRun = false;
    setTabBadges({ stdout: 0, compile: 0, deps: 0 });
    setStdinOpen(false);
    setStdinTranscript([]);
    setStdinEof(false);
    if (bundleState() !== "ready") setBundleState("fetching");
    startElapsedTimer();
    // "Main.java" is the fixed entrypoint for the editor - regardless of
    // which file the user has in focus, Run always invokes the class in
    // Main.java. If a lesson ever needs a different main, that's a
    // different variant (e.g. a test-runner variant).
    ensureWorker()?.postMessage({
      type: "run",
      files: files(),
      activeFile: "Main.java",
    } satisfies RunRequest);
  }

  function onStop() {
    // Send the shared-worker `stop` message so the inner (holding the
    // live ristretto) is terminated while the outer keeps its byte
    // caches + compiled Modules. Next Run is warm, not cold. (Before
    // this change we `worker.terminate()`d the outer too, which was a
    // full reset on every click.)
    worker?.postMessage({ type: "stop" } satisfies RunRequest);
    setRunState("idle");
    stopElapsedTimer();
  }

  function submitStdin(line: string) {
    if (stdinEof()) return;
    setStdinTranscript((prev) => [...prev, line]);
    // The program reads lines via Scanner - append a newline so
    // `nextLine()` finds a terminator.
    const bytes = new TextEncoder().encode(line + "\n");
    worker?.postMessage({ type: "stdin", bytes } satisfies RunRequest);
  }

  function closeStdin() {
    if (stdinEof()) return;
    setStdinEof(true);
    worker?.postMessage({ type: "stdin-close" } satisfies RunRequest);
  }

  function retryDeps() {
    if (worker) {
      worker.terminate();
      worker = null;
    }
    setBundleState("unknown");
    setDepsProgress(null);
    ensureWorker()?.postMessage({ type: "prefetch" } satisfies RunRequest);
  }

  const store: CodeRunnerStore = {
    vfs,
    files,
    activeFile,
    setActiveFile,
    setFileContent,
    deleteFile,
    renameFile,
    source,
    setSource,
    stdout,
    diagnostics,
    compileError,
    depsProgress,
    bundleState,
    runState,
    runElapsedSeconds,
    pipelinePhase,
    timings,
    memoryBytes,
    memoryPeakBytes,
    runFailure,
    activeConsoleTab,
    setActiveConsoleTab,
    tabBadges,
    isBusy,
    onRun,
    onStop,
    retryDeps,
    stdinOpen,
    stdinTranscript,
    stdinEof,
    submitStdin,
    closeStdin,
    symbolStore,
    anticipatedImports: () => props.anticipatedImports ?? [],
    tabFocusMode,
    setTabFocusMode,
  };

  return (
    <CodeRunnerContext.Provider value={store}>
      {props.children}
    </CodeRunnerContext.Provider>
  );
}
