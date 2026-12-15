import { createMemo, Show, type JSX } from "solid-js";
import type { EventDispatcher } from "@week0/events";
import { useIsMobile } from "@week0/utils";
import type { PanelEntry } from "@week0/workbench";
import type { MonacoEditorProps } from "../../CodeEditor";
import {
  CodeWorkbenchShell,
  activeFileMode,
  MarkdownPreview,
  type RecordingPlayback,
} from "../_shared";
import { useCodeRunner } from "../CodeRunner/code-runner-store";
import { StdoutPane } from "../CodeRunner/panes/StdoutPane";
import { CompilePane } from "../CodeRunner/panes/CompilePane";
import { simulateLayout } from "./layout";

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

export type SimulateProps = {
  monacoTheme: () => string;
  tabSize: () => number;
  registerThemes?: MonacoEditorProps["registerThemes"];
  dispatcher?: EventDispatcher;
  hideWeek0Regions?: MonacoEditorProps["hideWeek0Regions"];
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
  /** See `CodeRunnerProps.showAdvanced`. */
  showAdvanced?: () => boolean;
  labels?: {
    article?: string;
    files?: string;
    editor?: string;
    preview?: string;
    stdoutTab?: string;
    compileTab?: string;
    run?: string;
    stop?: string;
    compiling?: string;
    running?: string;
    loadingEditor?: string;
    enterEditor?: string;
  };
};

const CONSOLE_TAB_FOR_STORE: Record<string, string> = {
  stdout: "output",
  compile: "compile",
  deps: "compile",
};

export function Simulate(props: SimulateProps) {
  const store = useCodeRunner();
  const L = () => props.labels ?? {};
  const showAdvanced = () => props.showAdvanced?.() ?? false;
  const mode = () => activeFileMode(store.activeFile());

  const extraPanels = createMemo<Record<string, PanelEntry>>(() => {
    const entries: Record<string, PanelEntry> = {};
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
    if (showAdvanced()) {
      entries.compile = {
        title: L().compileTab ?? "Compile",
        content: () => <CompilePane />,
      };
    }
    // Simulator-specific panels will register here in follow-ups:
    // entries.inputs, entries.outputs, entries.waveforms, etc.
    return entries;
  });

  const isMobile = useIsMobile();
  const rebuildLayout = () =>
    simulateLayout({
      withArticle: Boolean(props.articleSlot),
      withFiles: Boolean(props.filesSlot),
      withSnippets: Boolean(props.snippetsSlot),
      consoleTabs: showAdvanced() ? ["output", "compile"] : ["output"],
      mobile: isMobile(),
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

  const activeTabHint = () => {
    const target = CONSOLE_TAB_FOR_STORE[store.activeConsoleTab()] ?? null;
    if (target === "compile" && !showAdvanced()) return null;
    return target;
  };

  const toolbarCenterExtras = () => (
    <Show when={mode() === "java"}>
      <button
        type="button"
        data-testid="simulate-run"
        data-phase={store.runState()}
        disabled={!isRunning() && store.isBusy()}
        onClick={() => (isRunning() ? store.onStop() : store.onRun())}
        classList={{
          "inline-flex items-center gap-1.5 rounded border border-background-offset px-3 py-1 text-xs font-medium text-background shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60": true,
          "bg-primary hover:bg-primary": !isRunning(),
          "bg-accent-danger hover:bg-accent-danger": isRunning(),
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
      hideWeek0Regions={props.hideWeek0Regions}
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
