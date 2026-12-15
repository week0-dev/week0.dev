import {
  createSignal,
  onCleanup,
  onMount,
  Show,
  type Component,
} from "solid-js";
import { Dynamic } from "solid-js/web";
import { bindRecorder } from "../../CodeEditor/bind-recorder";
import { getOrCreateModel } from "../../CodeEditor/utils";
import { bindJavaDiagnostics } from "../../CodeEditor/javaDiagnostics";
import type { EventDispatcher } from "@week0/events";
import type { MonacoEditorProps } from "../../CodeEditor";
import { useCodeRunner } from "./code-runner-store";

export type CodeEditorPaneProps = {
  monacoTheme: () => string;
  tabSize: () => number;
  registerThemes?: MonacoEditorProps["registerThemes"];
  dispatcher?: EventDispatcher;
  loadingLabel?: string;
  enterEditorLabel?: string;
  hideWeek0Regions?: MonacoEditorProps["hideWeek0Regions"];
};

export function CodeEditorPane(props: CodeEditorPaneProps) {
  console.log("[CodeEditorPane] body");
  const store = useCodeRunner();
  console.log("[CodeEditorPane] store ok", {
    activeFile: store.activeFile(),
    sourceLength: store.source()?.length,
  });
  const [Editor, setEditor] = createSignal<Component<MonacoEditorProps> | null>(
    null,
  );
  let unbindRecorder: (() => void) | undefined;

  onMount(async () => {
    console.log("[CodeEditorPane] onMount: importing CodeEditor");
    try {
      const mod = await import("../../CodeEditor");
      console.log("[CodeEditorPane] module loaded", {
        hasMonacoEditor: Boolean(mod.MonacoEditor),
      });
      setEditor(() => mod.MonacoEditor);
    } catch (err) {
      console.error("[CodeEditorPane] import failed", err);
    }
  });

  onCleanup(() => {
    unbindRecorder?.();
  });

  function languageOf(path: string): string {
    if (path.endsWith(".java")) return "java";
    if (path.endsWith(".md")) return "markdown";
    if (path.endsWith(".json")) return "json";
    return "plaintext";
  }

  return (
    <Show
      when={Editor()}
      fallback={
        <div class="p-3 text-xs text-foreground-muted">
          {props.loadingLabel ?? "Loading editor…"}
        </div>
      }
    >
      <Dynamic
        component={Editor()!}
        language={languageOf(store.activeFile())}
        value={store.source()}
        theme={props.monacoTheme()}
        path={store.activeFile()}
        ariaLabel={`Editing ${store.activeFile()}`}
        enterEditorLabel={props.enterEditorLabel}
        onTabFocusModeChange={store.setTabFocusMode}
        registerThemes={props.registerThemes}
        symbolStore={store.symbolStore}
        anticipatedImports={store.anticipatedImports}
        hideWeek0Regions={props.hideWeek0Regions}
        onChange={(val: string) => store.setSource(val)}
        onMount={(m, ed) => {
          // Pre-populate a model per file so later path switches reuse
          // models with the right contents. The active file's model is
          // already seeded by MonacoEditor from `value` above.
          for (const [path, content] of Object.entries(store.files())) {
            getOrCreateModel(m, content, languageOf(path), path);
          }
          unbindRecorder?.();
          if (props.dispatcher) {
            unbindRecorder = bindRecorder(ed, props.dispatcher, {
              fileOf: () => store.activeFile(),
            });
          }
          // Red-underline every compile diagnostic in its source file.
          // Reactive: effect re-runs whenever `store.diagnostics` changes,
          // including the next Run (clears old markers, adds new ones).
          bindJavaDiagnostics(m, store.diagnostics);
        }}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          tabSize: props.tabSize(),
          insertSpaces: true,
        }}
      />
    </Show>
  );
}
