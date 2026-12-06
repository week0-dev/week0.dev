import { createMemo, Show, type JSX } from "solid-js";
import type { EventDispatcher } from "@learnrobotics/events";
import type { PanelEntry } from "@learnrobotics/workbench";
import type { MonacoEditorProps } from "../../CodeEditor";
import {
  CodeWorkbenchShell,
  activeFileMode,
  defaultCodeShellLayout,
  MarkdownPreview,
  type RecordingPlayback,
} from "../_shared";
import { useCodeRunner } from "../CodeRunner/code-runner-store";
import { StdoutPane } from "../CodeRunner/panes/StdoutPane";
import { CompilePane } from "../CodeRunner/panes/CompilePane";
import { DepsPane } from "../CodeRunner/panes/DepsPane";

/**
 * Simulate variant — a code-editing surface built on the same shared
 * shell as CodeRunner, so the two share toolbar/workbench/layout chrome
 * and all Java-tooling plumbing. Slice 1 carries parity with CodeRunner;
 * simulator-specific features (input/output panes, sim-run button,
 * waveform scrubber, etc.) will land here as additional `extraPanels`
 * and `toolbarCenterExtras` without touching CodeRunner.
 *
 * Must be mounted inside a `<CodeRunnerProvider>` — the store is the
 * source of vfs + Java worker today. When Simulate-specific state
 * needs its own home, add a sibling store composed next to this one.
 */

export type SimulateCapability = "output" | "compile" | "deps";

const DEFAULT_CAPABILITIES: readonly SimulateCapability[] = [
  "output",
  "compile",
  "deps",
];

export type SimulateProps = {
  monacoTheme: () => string;
  tabSize: () => number;
  registerThemes?: MonacoEditorProps["registerThemes"];
  dispatcher?: EventDispatcher;
  articleSlot?: () => JSX.Element;
  snippetsSlot?: () => JSX.Element;
  toolbarLeft?: () => JSX.Element;
  toolbarRight?: () => JSX.Element;
  recording?: RecordingPlayback;
  editorActions?: () => JSX.Element;
  editorTitleLeading?: () => JSX.Element;
  filesActions?: () => JSX.Element;
  filesSlot?: () => JSX.Element;
  layoutStorageKey?: string;
  capabilities?: ReadonlyArray<SimulateCapability>;
  labels?: {
    article?: string;
    files?: string;
    editor?: string;
    preview?: string;
    stdoutTab?: string;
    compileTab?: string;
    depsTab?: string;
    run?: string;
    stop?: string;
    compiling?: string;
    running?: string;
    loadingEditor?: string;
  };
};

const CONSOLE_TAB_FOR_STORE: Record<string, string> = {
  stdout: "output",
  compile: "compile",
  deps: "deps",
};

export function Simulate(props: SimulateProps) {
  const store = useCodeRunner();
  const L = () => props.labels ?? {};

  const capabilities = () => props.capabilities ?? DEFAULT_CAPABILITIES;
  const has = (cap: SimulateCapability) => capabilities().includes(cap);
  const mode = () => activeFileMode(store.activeFile());

  const extraPanels = createMemo<Record<string, PanelEntry>>(() => {
    const entries: Record<string, PanelEntry> = {};
    if (has("output")) {
      entries.output = {
        title: () =>
          mode() === "markdown"
            ? (L().preview ?? "Preview")
            : (L().stdoutTab ?? "Output"),
        content: () =>
          mode() === "markdown" ? (
            <MarkdownPreview source={() => store.source()} />
          ) : (
            <StdoutPane />
          ),
      };
    }
    if (has("compile")) {
      entries.compile = {
        title: L().compileTab ?? "Compile",
        content: () => <CompilePane />,
      };
    }
    if (has("deps")) {
      entries.deps = {
        title: L().depsTab ?? "Deps",
        content: () => <DepsPane />,
      };
    }
    // Simulator-specific panels will register here in follow-ups:
    // entries.inputs, entries.outputs, entries.waveforms, etc.
    return entries;
  });

  const rebuildLayout = () =>
    defaultCodeShellLayout({
      withArticle: Boolean(props.articleSlot),
      withFiles: Boolean(props.filesSlot),
      withSnippets: Boolean(props.snippetsSlot),
      consoleTabs: (props.capabilities ?? DEFAULT_CAPABILITIES).filter(
        (c) => c === "output" || c === "compile" || c === "deps",
      ),
    });

  const isRunning = () =>
    store.runState() === "compiling" || store.runState() === "running";

  const runLabel = () => {
    const l = L();
    if (store.runState() === "compiling") {
      return `${l.stop ?? "Stop"} · ${l.compiling ?? "Compiling…"}`;
    }
    if (store.runState() === "running") {
      const running = l.running ?? "Running";
      return `${l.stop ?? "Stop"} · ${running} ${store.runElapsedSeconds()}s`;
    }
    return l.run ?? "Run";
  };

  const activeTabHint = () =>
    CONSOLE_TAB_FOR_STORE[store.activeConsoleTab()] ?? null;

  const toolbarCenterExtras = () => (
    <Show when={mode() === "java"}>
      <button
        type="button"
        data-testid="simulate-run"
        data-phase={store.runState()}
        disabled={!isRunning() && store.isBusy()}
        onClick={() => (isRunning() ? store.onStop() : store.onRun())}
        classList={{
          "inline-flex items-center gap-1.5 rounded border border-background-offset px-3 py-1 text-xs font-medium text-background shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60":
            true,
          "bg-primary hover:bg-primary/90": !isRunning(),
          "bg-accent-danger hover:bg-accent-danger/90": isRunning(),
        }}
      >
        {runLabel()}
      </button>
    </Show>
  );

  return (
    <CodeWorkbenchShell
      monacoTheme={props.monacoTheme}
      tabSize={props.tabSize}
      registerThemes={props.registerThemes}
      dispatcher={props.dispatcher}
      articleSlot={props.articleSlot}
      snippetsSlot={props.snippetsSlot}
      filesSlot={props.filesSlot}
      recording={props.recording}
      toolbarLeft={props.toolbarLeft}
      toolbarRight={props.toolbarRight}
      toolbarCenterExtras={toolbarCenterExtras}
      editorActions={props.editorActions}
      editorTitleLeading={props.editorTitleLeading}
      filesActions={props.filesActions}
      layoutStorageKey={props.layoutStorageKey ?? "workbench:simulate"}
      rebuildLayout={rebuildLayout}
      extraPanels={extraPanels}
      activeTabHint={activeTabHint}
      labels={props.labels}
    />
  );
}
