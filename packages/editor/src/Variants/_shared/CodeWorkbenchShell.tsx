import {
  createEffect,
  createMemo,
  createSignal,
  on,
  onMount,
  Show,
  type JSX,
} from "solid-js";
import type { EventDispatcher } from "@week0/events";
import {
  Workbench,
  createPersistedLayout,
  findStackById,
  findStackContainingTab,
  focusTab,
  openLayoutPanel,
  splitStackWithTab,
  type PanelEntry,
  type PanelLayout,
  type PanelRegistry,
} from "@week0/workbench";
import { ReplayControls } from "../../Panels/ReplayControls";
import type { MonacoEditorProps } from "../../CodeEditor";
import { FormatButton, type FormatLanguage } from "../../Shared/Format";
import { MarkdownPreview } from "../../Shared/MarkdownPreview";
import {
  createReplayHost,
  type CodeReplayController,
  type ReplayController,
} from "../../replay";
import { useCodeRunner } from "../CodeRunner/code-runner-store";
import { CodeEditorPane } from "../CodeRunner/CodeEditorPane";
import { ReplayEditorPane } from "../CodeRunner/ReplayEditorPane";
import type { RecordingPlayback } from "./types";

/**
 * Common chrome for code-editing variants (CodeRunner, Simulate). Owns:
 *
 * - Workbench mount + layout persistence
 * - Toolbar scaffold (left title region, Reset/Format center, right slot)
 * - Built-in panel entries: `editor`, `article?`, `snippets?`, `files?`,
 *   `replay-editor?` (presence driven by whether the matching slot prop
 *   is set)
 * - Client-only mount gate so SSR doesn't paint the Run button with a
 *   dead onClick before hydration
 *
 * Variant hooks (what the shell doesn't know about):
 *
 * - `extraPanels` — tabs beyond the built-ins. Keyed by tab id.
 * - `toolbarCenterExtras` — slot between Format and the right-hand
 *   toolbar for variant-specific buttons (Run, sim controls, etc.)
 * - `activeTabHint` — reactive signal that, when non-null, nudges
 *   workbench focus to that tab id. CodeRunner wires this to
 *   `store.activeConsoleTab()` so new log/diagnostic/deps events
 *   auto-promote their tab.
 *
 * Must be mounted inside a `<CodeRunnerProvider>`. Shell reads the vfs
 * (`activeFile`, `source`, `setSource`) directly from the store so the
 * Format button and editor panel work without caller wiring.
 */
export type CodeWorkbenchShellProps = {
  monacoTheme: () => string;
  tabSize: () => number;
  registerThemes?: MonacoEditorProps["registerThemes"];
  dispatcher?: EventDispatcher;

  /** Optional article panel (lesson body). */
  articleSlot?: () => JSX.Element;
  /** Optional separate Snippets tab beside the article. */
  snippetsSlot?: () => JSX.Element;
  /** Optional files panel (project file tree). */
  filesSlot?: () => JSX.Element;
  /** Optional recording playback → mounts a read-only replay editor pane
   * in the layout and binds ReplayControls to its controller. */
  recording?: RecordingPlayback;

  /** Called when the replay editor mounts and hands up its controller.
   * Variants that want to expose replay to their caller use this. */
  onReplayReady?: (controller: ReplayController) => void;
  /** When true, the Replay tab is focused on mount. The dev recorder's
   * EditStage uses this so the author lands on the replay. */
  autoFocusRecording?: boolean;

  /** Left chrome region. Lesson title, breadcrumb, back link. */
  toolbarLeft?: () => JSX.Element;
  /** Right chrome region. Export buttons, overflow menus. */
  toolbarRight?: () => JSX.Element;
  /** Variant-specific toolbar buttons between Format and the right
   * region. Where CodeRunner puts its Run button. */
  toolbarCenterExtras?: () => JSX.Element;

  /** Right-aligned content in the editor tab bar while the editor tab
   * is active. Typically: AutosaveIndicator + EditorActionsMenu. */
  editorActions?: () => JSX.Element;
  editorTitleLeading?: () => JSX.Element;
  filesActions?: () => JSX.Element;

  /** localStorage key for the persisted layout. */
  layoutStorageKey: string;
  /** Called once to seed the persisted layout AND again when the user
   * hits Reset. Variant owns which panels exist in the default shape. */
  rebuildLayout: () => PanelLayout;

  /** Panels the variant adds beyond the built-ins. Called reactively so
   * entries can depend on signals (e.g. toggling a tab's title or body
   * on store state). */
  extraPanels?: () => Record<string, PanelEntry>;
  /** Reactive signal of a tab id to focus. The shell calls `focusTab`
   * whenever this returns a non-null value (deferred past mount). */
  activeTabHint?: () => string | null;

  labels?: {
    article?: string;
    files?: string;
    editor?: string;
    preview?: string;
    stdoutTab?: string;
    loadingEditor?: string;
  };
};

/** Pick a toolchain UI by file extension: `.md` → markdown preview, else Java. */
function activeFileMode(path: string): "java" | "markdown" {
  return path.endsWith(".md") ? "markdown" : "java";
}

function formatLanguageOf(path: string): FormatLanguage | null {
  if (path.endsWith(".java")) return "java";
  if (path.endsWith(".md")) return "markdown";
  return null;
}

export function CodeWorkbenchShell(props: CodeWorkbenchShellProps) {
  const store = useCodeRunner();
  const L = () => props.labels ?? {};
  const [replayController, setReplayController] = createSignal<
    CodeReplayController | undefined
  >(undefined);
  // Shell-owned audio element for replay. Mounted once (via the JSX
  // tree) when `props.recording` is set so the controller is live and
  // ReplayControls isn't disabled even before the student opens the
  // replay tab. The ReplayEditorPane later calls
  // `controller.attachEditor(...)` when its Monaco mounts.
  let replayAudioEl: HTMLAudioElement | undefined;

  // Client-only mount gate — SSR'd Run buttons with dead onClick cause
  // e2e clicks that land before hydration to silently no-op.
  const [mounted, setMounted] = createSignal(false);
  onMount(() => setMounted(true));

  // Build the host as soon as `props.recording` and the audio element
  // are both available. Keep `onReplayReady` fired at the same moment
  // the shell-local controller is set so downstream callers
  // (dev/record.tsx -> ReplayControls above the shell) see it.
  const initReplayHost = () => {
    if (!props.recording || !replayAudioEl) return;
    const controller = createReplayHost({
      events: props.recording.events,
      audio: replayAudioEl,
    });
    setReplayController(controller);
    props.onReplayReady?.(controller);
  };

  const mode = () => activeFileMode(store.activeFile());

  const registry = createMemo<PanelRegistry>(() => {
    const entries: PanelRegistry = {
      editor: {
        title: () => store.activeFile() || (L().editor ?? "Editor"),
        content: () => (
          <CodeEditorPane
            monacoTheme={props.monacoTheme}
            tabSize={props.tabSize}
            registerThemes={props.registerThemes}
            dispatcher={props.dispatcher}
            loadingLabel={L().loadingEditor}
          />
        ),
        headerActions: props.editorActions
          ? () => props.editorActions!()
          : undefined,
      },
    };
    if (props.articleSlot) {
      entries.article = {
        title: L().article ?? "Lesson",
        content: () => props.articleSlot!(),
      };
    }
    if (props.snippetsSlot) {
      entries.snippets = {
        title: "Snippets",
        content: () => props.snippetsSlot!(),
      };
    }
    if (props.filesSlot) {
      entries.files = {
        title: L().files ?? "Files",
        content: () => props.filesSlot!(),
      };
    }
    if (props.recording) {
      const rec = props.recording;
      entries["replay-editor"] = {
        title: "Replay",
        // Reactive on `replayController()` via <Show>: when the audio
        // element ref callback fires and the host builds, Solid swaps
        // the fallback for the live editor without re-mounting the
        // whole tab. An imperative `if (!c) return fallback` reads the
        // signal once at call time and freezes the branch — the tab
        // was stuck on "Loading editor…" even after the host arrived.
        content: () => (
          <Show
            when={replayController()}
            keyed
            fallback={
              <div class="p-3 text-xs text-foreground-muted">
                {L().loadingEditor ?? "Loading replay…"}
              </div>
            }
          >
            {(controller) => (
              <ReplayEditorPane
                events={rec.events}
                controller={controller}
                monacoTheme={props.monacoTheme}
                tabSize={props.tabSize}
                registerThemes={props.registerThemes}
                loadingLabel={L().loadingEditor}
              />
            )}
          </Show>
        ),
      };
    }
    if (props.extraPanels) {
      const extras = props.extraPanels();
      for (const id in extras) entries[id] = extras[id];
    }
    return entries;
  });

  const [layout, setLayout] = createPersistedLayout(
    props.layoutStorageKey,
    props.rebuildLayout(),
  );

  // Split a Replay stack off the bottom of the editor stack when a
  // recording is present but the persisted (or default) layout doesn't
  // already carry it. Top/bottom (vertical split) means the student
  // watches the replay while their own editor is still visible above —
  // avoids the tab-swapping dance the sibling-tab layout required.
  createEffect(() => {
    if (!props.recording) return;
    const current = layout();
    const owning = findStackContainingTab(current, "replay-editor");
    if (owning) {
      // Tab is already in the (persisted) layout. If the caller asked us to
      // auto-focus, make sure it's the active tab — a stale localStorage
      // layout can land us on another tab in its stack, which is why
      // record-edit's replay sometimes appeared blank (tab existed but a
      // different one was focused).
      if (props.autoFocusRecording && owning.active !== "replay-editor") {
        setLayout(focusTab(current, "replay-editor"));
      }
      return;
    }
    const editorStack = findStackById(current, "editor");
    if (!editorStack) return;
    const next = splitStackWithTab(
      current,
      editorStack.id,
      "replay-editor",
      "bottom",
    );
    if (next !== current) setLayout(next);
  });

  // When the running program asks for stdin for the first time, split
  // a new "Input" stack off the Output stack. The panel content itself
  // is contributed through `extraPanels` by the variant (CodeRunner
  // registers it conditionally on `store.stdinOpen()`), so we only
  // need to arrange the layout here.
  createEffect(() => {
    if (!store.stdinOpen()) return;
    const current = layout();
    if (findStackContainingTab(current, "stdin")) {
      // Already present — the user may have moved it; leave their
      // arrangement alone.
      return;
    }
    const outputStack = findStackContainingTab(current, "output");
    if (!outputStack) return;
    const next = splitStackWithTab(current, outputStack.id, "stdin", "bottom");
    if (next !== current) setLayout(next);
  });

  // Variant-driven focus hint (CodeRunner: store.activeConsoleTab).
  // Deferred so the mount-time read doesn't override the persisted or
  // default active tab on first paint.
  if (props.activeTabHint) {
    const hint = props.activeTabHint;
    createEffect(
      on(
        hint,
        (tabId) => {
          if (!tabId) return;
          setLayout(focusTab(layout(), tabId));
        },
        { defer: true },
      ),
    );
  }

  // Markdown-only files auto-swap the output tab's body to a live preview
  // of the source. This belongs here because it ties the built-in
  // `editor` + `output` pair together — but since `output` is a
  // variant-provided panel, we don't know about it in the shell. The
  // variant handles its own markdown preview inside its output panel if
  // it wants it; shell exposes `mode()` and `MarkdownPreview` for reuse.
  void mode;

  return (
    <Show
      when={mounted()}
      fallback={
        <div
          data-testid="workbench-loading"
          class="flex h-full w-full items-center justify-center text-xs text-foreground-muted"
        >
          Loading editor…
        </div>
      }
    >
      <div class="flex h-full min-h-0 w-full min-w-0 flex-col">
        <div class="flex min-h-7 shrink-0 items-stretch border-b border-background-offset bg-background">
          <div class="flex min-w-0 flex-1 items-center gap-3 border-r border-background-offset px-4 py-2">
            {props.toolbarLeft?.()}
          </div>
          <div class="flex shrink-0 items-center gap-3 px-4 py-2">
            <button
              type="button"
              data-testid="workbench-open-layout"
              onClick={() => setLayout(openLayoutPanel(layout()))}
              title="Open the Layout tab (tree view + reset)"
              class="inline-flex items-center gap-1.5 rounded border border-background-offset px-2 py-1 text-xs text-foreground-muted hover:bg-background-offset hover:text-foreground"
            >
              Layout
            </button>
            <Show when={formatLanguageOf(store.activeFile())}>
              {(lang) => (
                <FormatButton
                  language={lang()}
                  tabSize={props.tabSize}
                  getValue={() => store.source()}
                  setValue={(next) => store.setSource(next)}
                />
              )}
            </Show>
            {props.toolbarCenterExtras?.()}
            <Show when={props.recording}>
              <ReplayControls controller={replayController()} />
            </Show>
          </div>
          <Show when={props.toolbarRight}>
            <div class="flex shrink-0 items-center gap-2 border-l border-background-offset px-4 py-2">
              {props.toolbarRight!()}
            </div>
          </Show>
        </div>
        <div class="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          <Workbench
            layout={layout()}
            registry={registry()}
            onLayoutChange={setLayout}
            rebuildLayout={props.rebuildLayout}
          />
        </div>
        <Show when={props.recording}>
          {(rec) => (
            <audio
              ref={(el) => {
                replayAudioEl = el;
                initReplayHost();
              }}
              src={rec().audioUrl}
              preload="auto"
              class="hidden"
            />
          )}
        </Show>
      </div>
    </Show>
  );
}

// Re-exports so variants can reach for the shell's own building blocks
// without reaching into unrelated siblings.
export { MarkdownPreview, activeFileMode };
