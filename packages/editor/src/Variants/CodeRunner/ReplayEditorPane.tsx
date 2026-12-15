import {
  createSignal,
  onCleanup,
  onMount,
  Show,
  type Component,
} from "solid-js";
import { Dynamic } from "solid-js/web";
import type { ReplayEvent } from "@week0/events";
import type { ReplayController } from "@week0/replay";
import type { MonacoEditorProps } from "../../CodeEditor";
import { MonacoFileSink } from "../../replay/MonacoFileSink";

export type ReplayEditorPaneProps = {
  events: readonly ReplayEvent[];
  /** Pre-built controller, owned by the surrounding shell. The pane
   *  contributes its Monaco as a FileSink on mount and clears it on
   *  unmount — the controller stays live even when the replay tab
   *  isn't active. */
  controller: ReplayController;
  monacoTheme: () => string;
  tabSize: () => number;
  registerThemes?: MonacoEditorProps["registerThemes"];
  loadingLabel?: string;
  enterEditorLabel?: string;
};

/**
 * Readonly Monaco editor that attaches to an existing `ReplayController`.
 * The shell owns the host (audio element + engine); this pane just
 * contributes a MonacoFileSink via `controller.attachEditor` on mount.
 */
export function ReplayEditorPane(props: ReplayEditorPaneProps) {
  const [Editor, setEditor] = createSignal<Component<MonacoEditorProps> | null>(
    null,
  );

  onMount(async () => {
    try {
      const mod = await import("../../CodeEditor");
      setEditor(() => mod.MonacoEditor);
    } catch (err) {
      console.error("[ReplayEditorPane] import failed", err);
    }
  });

  // Walk the event stream for the initial file path + content so Monaco
  // mounts against a sensible model from the first paint, instead of a
  // blank editor that flickers once `attachEditor` replays into it.
  const initEvent = () => {
    const first = props.events[0];
    if (!first || first.type !== "init") return null;
    return first;
  };

  const initialPath = () => initEvent()?.activeFile ?? "Replay.java";
  const initialValue = () => {
    const init = initEvent();
    if (!init) return "";
    return init.files[init.activeFile] ?? "";
  };

  function languageOf(path: string): string {
    if (path.endsWith(".java")) return "java";
    if (path.endsWith(".md")) return "markdown";
    if (path.endsWith(".json")) return "json";
    return "plaintext";
  }

  return (
    <div
      // `min-h-0 min-w-0` is load-bearing: without them, flex-item default
      // `min-size: auto` prevents the Monaco child from shrinking below its
      // intrinsic size. In vertical splits (editor stacked on replay-editor)
      // that leaks measurement pressure upward and makes the console-col
      // splitter jitter when the layout is tight.
      class="replay-editor-pane relative flex h-full min-h-0 w-full min-w-0 flex-col"
      data-testid="replay-editor-pane"
    >
      <Show
        when={Editor()}
        fallback={
          <div class="p-3 text-xs text-foreground-muted">
            {props.loadingLabel ?? "Loading replay…"}
          </div>
        }
      >
        <Dynamic
          component={Editor()!}
          language={languageOf(initialPath())}
          value={initialValue()}
          theme={props.monacoTheme()}
          path={`replay://${initialPath()}`}
          ariaLabel={`Replaying ${initialPath()}`}
          enterEditorLabel={props.enterEditorLabel}
          registerThemes={props.registerThemes}
          options={{
            readOnly: true,
            minimap: { enabled: false },
            fontSize: 14,
            tabSize: props.tabSize(),
            insertSpaces: true,
            domReadOnly: true,
          }}
          onMount={(monaco, editor) => {
            props.controller.swapSink(new MonacoFileSink(monaco, editor));
            onCleanup(() => props.controller.clearSink());
          }}
        />
      </Show>
    </div>
  );
}
