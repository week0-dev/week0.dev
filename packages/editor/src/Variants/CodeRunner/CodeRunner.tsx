import { createMemo, Show, type JSX } from "solid-js";
import type { EventDispatcher } from "@learnrobotics/events";
import type { PanelEntry } from "@learnrobotics/workbench";
import type { MonacoEditorProps } from "../../CodeEditor";
import type { ReplayController } from "../../replay";
import {
  CodeWorkbenchShell,
  activeFileMode,
  defaultCodeShellLayout,
  MarkdownPreview,
  type RecordingPlayback,
} from "../_shared";
import { useCodeRunner } from "./code-runner-store";
import { StdoutPane } from "./panes/StdoutPane";
import { StdinPane } from "./panes/StdinPane";
import { CompilePane } from "./panes/CompilePane";
import { DepsPane } from "./panes/DepsPane";

/**
 * Capabilities a CodeRunner mount declares it supports. The default
 * `["output", "compile", "deps"]` reflects the current Java toolchain;
 * variants that don't need compile diagnostics or dependency management
 * omit those entries and the panels disappear from the registry + layout.
 */
export type CodeRunnerCapability = "output" | "compile" | "deps";

const DEFAULT_CAPABILITIES: readonly CodeRunnerCapability[] = [
  "output",
  "compile",
  "deps",
];

export type { RecordingPlayback };

export type CodeRunnerProps = {
  monacoTheme: () => string;
  tabSize: () => number;
  registerThemes?: MonacoEditorProps["registerThemes"];
  dispatcher?: EventDispatcher;
  articleSlot?: () => JSX.Element;
  articleBare?: boolean;
  /** Optional separate "Snippets" panel sitting beside the article. */
  snippetsSlot?: () => JSX.Element;
  toolbarLeft?: () => JSX.Element;
  toolbarRight?: () => JSX.Element;
  recording?: RecordingPlayback;
  /** Fired when the replay editor pane mounts and hands up its controller.
   * Callers that drive their own playback UI (e.g. the dev recorder's
   * EditStage) capture it here. */
  onReplayReady?: (controller: ReplayController) => void;
  /** When true, the Replay tab is focused on mount instead of the editor. */
  autoFocusRecording?: boolean;
  editorActions?: () => JSX.Element;
  editorTitleLeading?: () => JSX.Element;
  filesActions?: () => JSX.Element;
  filesSlot?: () => JSX.Element;
  layoutStorageKey?: string;
  capabilities?: ReadonlyArray<CodeRunnerCapability>;
  labels?: {
    article?: string;
    files?: string;
    editor?: string;
    console?: string;
    preview?: string;
    stdoutTab?: string;
    compileTab?: string;
    depsTab?: string;
    stdinTab?: string;
    run?: string;
    stop?: string;
    downloading?: string;
    retry?: string;
    compiling?: string;
    running?: string;
    loadingEditor?: string;
  };
};

/** Maps the store's `activeConsoleTab` enum to its workbench tab id. */
const CONSOLE_TAB_FOR_STORE: Record<string, string> = {
  stdout: "output",
  compile: "compile",
  deps: "deps",
};

export function CodeRunner(props: CodeRunnerProps) {
  const store = useCodeRunner();
  const L = () => props.labels ?? {};

  const capabilities = () => props.capabilities ?? DEFAULT_CAPABILITIES;
  const has = (cap: CodeRunnerCapability) => capabilities().includes(cap);
  const mode = () => activeFileMode(store.activeFile());

  // Java-specific panels. The shell owns editor/article/snippets/files/
  // replay-editor; everything we add here is what makes this a "Java code
  // runner" specifically.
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
    // Only register the Input panel once the running program has
    // actually asked for stdin. The shell's effect then splits it off
    // the Output stack on the same tick.
    if (store.stdinOpen()) {
      entries.stdin = {
        title: L().stdinTab ?? "Input",
        content: () => <StdinPane />,
      };
    }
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

  const activeTabHint = () => CONSOLE_TAB_FOR_STORE[store.activeConsoleTab()] ?? null;

  const toolbarCenterExtras = () => (
    <Show when={mode() === "java"}>
      <button
        type="button"
        data-testid="playground-run"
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
      onReplayReady={props.onReplayReady}
      autoFocusRecording={props.autoFocusRecording}
      toolbarLeft={props.toolbarLeft}
      toolbarRight={props.toolbarRight}
      toolbarCenterExtras={toolbarCenterExtras}
      editorActions={props.editorActions}
      editorTitleLeading={props.editorTitleLeading}
      filesActions={props.filesActions}
      layoutStorageKey={props.layoutStorageKey ?? "workbench:code-runner"}
      rebuildLayout={rebuildLayout}
      extraPanels={extraPanels}
      activeTabHint={activeTabHint}
      labels={props.labels}
    />
  );
}
