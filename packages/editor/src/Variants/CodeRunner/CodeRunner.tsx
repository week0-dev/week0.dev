import { createMemo, Show, type JSX } from "solid-js";
import type { EventDispatcher } from "@week0/events";
import { useIsMobile } from "@week0/utils";
import type { PanelEntry } from "@week0/workbench";
import type { MonacoEditorProps } from "../../CodeEditor";
import type { ReplayController } from "@week0/replay";
import {
  CodeWorkbenchShell,
  activeFileMode,
  MarkdownPreview,
  type RecordingPlayback,
} from "../_shared";
import { useCodeRunner } from "./code-runner-store";
import { codeRunnerLayout } from "./layout";
import { StdoutPane } from "./panes/StdoutPane";
import { StdinPane } from "./panes/StdinPane";
import { CompilePane } from "./panes/CompilePane";

export type { RecordingPlayback };

export type CodeRunnerProps = {
  monacoTheme: () => string;
  tabSize: () => number;
  registerThemes?: MonacoEditorProps["registerThemes"];
  dispatcher?: EventDispatcher;
  hideWeek0Regions?: MonacoEditorProps["hideWeek0Regions"];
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
  /** User's `showAdvanced` preference. The Compile tab is always
   * visible; this toggles the advanced sections inside it (deps
   * progress, phase label, init/compile timings, wasm memory). */
  showAdvanced?: () => boolean;
  labels?: {
    article?: string;
    files?: string;
    editor?: string;
    console?: string;
    preview?: string;
    stdoutTab?: string;
    compileTab?: string;
    stdinTab?: string;
    run?: string;
    stop?: string;
    downloading?: string;
    retry?: string;
    compiling?: string;
    running?: string;
    loadingEditor?: string;
    enterEditor?: string;
  };
};

/** Maps the store's `activeConsoleTab` enum to its workbench tab id.
 * `deps` folds into `compile` since the two panes were merged. */
const CONSOLE_TAB_FOR_STORE: Record<string, string> = {
  stdout: "output",
  compile: "compile",
  deps: "compile",
};

export function CodeRunner(props: CodeRunnerProps) {
  const store = useCodeRunner();
  const L = () => props.labels ?? {};
  const showAdvanced = () => props.showAdvanced?.() ?? false;
  const mode = () => activeFileMode(store.activeFile());

  // Java-specific panels. The shell owns editor/article/snippets/files/
  // replay-editor; everything we add here is what makes this a "Java code
  // runner" specifically.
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
    entries.compile = {
      title: L().compileTab ?? "Compile",
      content: () => <CompilePane advanced={showAdvanced} />,
    };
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

  const isMobile = useIsMobile();
  const rebuildLayout = () =>
    codeRunnerLayout({
      withArticle: Boolean(props.articleSlot),
      withFiles: Boolean(props.filesSlot),
      withSnippets: Boolean(props.snippetsSlot),
      consoleTabs: ["output", "compile"],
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

  const activeTabHint = () =>
    CONSOLE_TAB_FOR_STORE[store.activeConsoleTab()] ?? null;

  const toolbarCenterExtras = () => (
    <Show when={mode() === "java"}>
      <button
        type="button"
        data-testid="playground-run"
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
