import { createMemo, type JSX } from "solid-js";
import type { EventDispatcher } from "@week0/events";
import { useIsMobile } from "@week0/utils";
import type { PanelEntry } from "@week0/workbench";
import type { MonacoEditorProps } from "../../CodeEditor";
import {
  CodeWorkbenchShell,
  MarkdownPreview,
  type RecordingPlayback,
} from "../_shared";
import { useCodeRunner } from "../CodeRunner/code-runner-store";
import { markdownViewerLayout } from "./layout";

/**
 * MarkdownViewer variant — article + markdown editor + live preview.
 * No Run button, no toolchain, no compile pane. The lesson route picks
 * this variant when the starter's language is markdown; the student
 * edits a `.md` file and sees the rendered body in the preview panel.
 *
 * Must still mount inside a `<CodeRunnerProvider>` because the shared
 * `CodeEditorPane` reads `useCodeRunner()` for active-file + source +
 * setSource. The Java worker sits idle — nothing triggers a run.
 */

export type MarkdownViewerProps = {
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
  labels?: {
    article?: string;
    files?: string;
    editor?: string;
    preview?: string;
    loadingEditor?: string;
    enterEditor?: string;
  };
};

export function MarkdownViewer(props: MarkdownViewerProps) {
  const store = useCodeRunner();
  const L = () => props.labels ?? {};

  const extraPanels = createMemo<Record<string, PanelEntry>>(() => ({
    preview: {
      title: L().preview ?? "Preview",
      content: () => <MarkdownPreview source={() => store.source()} />,
    },
  }));

  const isMobile = useIsMobile();
  const rebuildLayout = () =>
    markdownViewerLayout({
      withFiles: Boolean(props.filesSlot),
      withSnippets: Boolean(props.snippetsSlot),
      mobile: isMobile(),
    });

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
      editorActions={props.editorActions}
      editorTitleLeading={props.editorTitleLeading}
      filesActions={props.filesActions}
      layoutStorageKey={props.layoutStorageKey ?? "workbench:markdown-viewer"}
      rebuildLayout={rebuildLayout}
      extraPanels={extraPanels}
      labels={props.labels}
    />
  );
}
