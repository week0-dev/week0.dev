import type { Monaco } from "@monaco-editor/loader";
import type * as monacoEditor from "monaco-editor";
import type { FileSink, MonacoChange, MonacoRange } from "@week0/events";
import { getOrCreateModel } from "../CodeEditor/utils";

function languageOf(path: string): string {
  if (path.endsWith(".java")) return "java";
  if (path.endsWith(".md")) return "markdown";
  if (path.endsWith(".json")) return "json";
  return "plaintext";
}

/**
 * FileSink backed by a single Monaco editor instance. Owned by useReplayHost.
 * The editor is expected to be in readOnly mode — the sink mutates models
 * directly, not through user edits.
 */
export type MonacoFileSinkOptions = {
  /** URI scheme prefix so replay models don't collide with the student's
   * live models (which live under the plain path). Default `replay://`. */
  pathPrefix?: string;
};

export class MonacoFileSink implements FileSink {
  private readonly prefix: string;
  // A ContentWidget rendered at the recorded caret's (line, column).
  // Lets us visualize the recorder's cursor without moving the real
  // Monaco caret (which would steal focus + scroll the live editor if
  // the model were ever shared, and shows a jumpy cursor-line-highlight
  // on readOnly editors). CSS for `.replay-cursor-marker` draws a thin
  // accent-colored bar at the widget's position.
  private cursorPosition: { lineNumber: number; column: number } | null = null;
  private cursorWidget: monacoEditor.editor.IContentWidget | null = null;

  constructor(
    private readonly monaco: Monaco,
    private readonly editor: monacoEditor.editor.IStandaloneCodeEditor,
    options?: MonacoFileSinkOptions,
  ) {
    this.prefix = options?.pathPrefix ?? "replay://";
  }

  private uriFor(path: string): string {
    return `${this.prefix}${path}`;
  }

  private ensureCursorWidget(): monacoEditor.editor.IContentWidget {
    if (this.cursorWidget) return this.cursorWidget;
    const dom = document.createElement("div");
    dom.className = "replay-cursor-marker";
    dom.setAttribute("aria-hidden", "true");
    const widget: monacoEditor.editor.IContentWidget = {
      getId: () => "replay-cursor",
      getDomNode: () => dom,
      getPosition: () => {
        if (!this.cursorPosition) return null;
        return {
          position: this.cursorPosition,
          preference: [
            this.monaco.editor.ContentWidgetPositionPreference.EXACT,
          ],
        };
      },
    };
    this.editor.addContentWidget(widget);
    this.cursorWidget = widget;
    return widget;
  }

  replaceAllFiles(files: Record<string, string>, activeFile: string): void {
    // Create a model for every path so later `setActiveFile` can swap without
    // re-seeding. Reset each model's value — Monaco de-dupes models by URI,
    // so without this a reload would reuse stale content.
    for (const [path, content] of Object.entries(files)) {
      const model = getOrCreateModel(
        this.monaco,
        content,
        languageOf(path),
        this.uriFor(path),
      );
      if (model.getValue() !== content) {
        model.setValue(content);
      }
    }
    this.setActiveFile(activeFile);
  }

  applyEdit(file: string, changes: readonly MonacoChange[]): void {
    const model = this.getModel(file);
    model.applyEdits(
      changes.map((c) => ({
        range: c.range,
        text: c.text,
        forceMoveMarkers: true,
      })),
    );
  }

  setActiveFile(file: string): void {
    const model = this.getModel(file);
    if (this.editor.getModel() !== model) {
      this.editor.setModel(model);
    }
  }

  createFile(file: string, initialContent: string): void {
    getOrCreateModel(
      this.monaco,
      initialContent,
      languageOf(file),
      this.uriFor(file),
    );
  }

  deleteFile(file: string): void {
    const uri = this.monaco.Uri.parse(this.uriFor(file));
    const model = this.monaco.editor.getModel(uri);
    model?.dispose();
  }

  renameFile(from: string, to: string): void {
    const src = this.monaco.editor.getModel(
      this.monaco.Uri.parse(this.uriFor(from)),
    );
    if (!src) return;
    const content = src.getValue();
    const lang = languageOf(to);
    getOrCreateModel(this.monaco, content, lang, this.uriFor(to));
    src.dispose();
  }

  setCursor(file: string, line: number, column: number): void {
    const model = this.getModel(file);
    if (this.editor.getModel() !== model) this.editor.setModel(model);
    // Move the virtual replay caret only — a content widget — and keep
    // the real Monaco cursor out of the way. CSS hides the real caret
    // in replay panes (see `web/src/styles.css`); `editor.setPosition`
    // would still focus + scroll the viewport, so we re-use Monaco's
    // reveal logic without touching position state.
    this.cursorPosition = { lineNumber: line, column };
    const widget = this.ensureCursorWidget();
    this.editor.layoutContentWidget(widget);
    this.editor.revealPositionInCenterIfOutsideViewport({
      lineNumber: line,
      column,
    });
  }

  setSelection(_file: string, _ranges: readonly MonacoRange[]): void {
    // Intentional no-op in replay: moving the real Monaco selection
    // steals focus + highlights the readOnly editor's current line in
    // a way that reads as a live edit indicator. Selection replay in
    // a non-caret-moving form is a follow-up (overlay decorations).
  }

  private getModel(file: string): monacoEditor.editor.ITextModel {
    // If the model hasn't been created yet (shouldn't happen post-init, but
    // defensive), make an empty one so applyEdit doesn't throw.
    return getOrCreateModel(
      this.monaco,
      "",
      languageOf(file),
      this.uriFor(file),
    );
  }
}
