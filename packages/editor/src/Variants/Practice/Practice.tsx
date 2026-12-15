import { createMemo, Show, type JSX } from "solid-js";
import type { EventDispatcher } from "@week0/events";
import { useIsMobile } from "@week0/utils";
import type { PanelEntry } from "@week0/workbench";
import { PracticeField } from "@week0/practice-field";
import type { MonacoEditorProps } from "../../CodeEditor";
import {
  CodeWorkbenchShell,
  activeFileMode,
  MarkdownPreview,
  type RecordingPlayback,
} from "../_shared";
import { useCodeRunner } from "../CodeRunner/code-runner-store";
import { StdoutPane } from "../CodeRunner/panes/StdoutPane";
import { StdinPane } from "../CodeRunner/panes/StdinPane";
import { CompilePane } from "../CodeRunner/panes/CompilePane";
import { practiceLayout } from "./layout";

/**
 * Practice variant — same shell as CodeRunner with an extra `field`
 * panel rendering the practice field. No wire-up to the running
 * program yet; the field is a static panel placeholder.
 *
 * Must be mounted inside a `<CodeRunnerProvider>`.
 */

export type PracticeProps = {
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
    stdinTab?: string;
    fieldTab?: string;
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

export function Practice(props: PracticeProps) {
  const store = useCodeRunner();
  const L = () => props.labels ?? {};
  const showAdvanced = () => props.showAdvanced?.() ?? false;
  const mode = () => activeFileMode(store.activeFile());

  const extraPanels = createMemo<Record<string, PanelEntry>>(() => {
    const entries: Record<string, PanelEntry> = {};
    entries.field = {
      title: L().fieldTab ?? "Field",
      content: () => (
        <div
          class="flex h-full w-full items-center justify-center"
          style={{ "container-type": "size" }}
        >
          <PracticeField />
        </div>
      ),
    };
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
    practiceLayout({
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
        data-testid="practice-run"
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
      hideFormat={true}
      editorActions={props.editorActions}
      editorTitleLeading={props.editorTitleLeading}
      filesActions={props.filesActions}
      layoutStorageKey={props.layoutStorageKey ?? "workbench:practice"}
      rebuildLayout={rebuildLayout}
      extraPanels={extraPanels}
      activeTabHint={activeTabHint}
      labels={props.labels}
    />
  );
}
