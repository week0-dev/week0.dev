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
import { useIsMobile } from "@week0/utils";
import {
  Workbench,
  createPersistedLayout,
  findStackById,
  findStackContainingTab,
  focusTab,
  normalizeLayout,
  openLayoutPanel,
  removeTab,
  splitStackWithTab,
  type PanelEntry,
  type PanelLayout,
  type PanelRegistry,
} from "@week0/workbench";
import { ReplayControls } from "../../Panels/ReplayControls";
import type { MonacoEditorProps } from "../../CodeEditor";
import { FormatButton, type FormatLanguage } from "../../Shared/Format";
import { MarkdownPreview } from "../../Shared/MarkdownPreview";
import { createReplayController, type ReplayController } from "@week0/replay";
import { useCodeRunner } from "../CodeRunner/code-runner-store";
import { CodeEditorPane } from "../CodeRunner/CodeEditorPane";
import { ReplayEditorPane } from "../CodeRunner/ReplayEditorPane";
import type { RecordingPlayback } from "./types";
import { LayoutControlContext } from "./layout-control";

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
  /** Reactive accessor: when true, the editor hides fenced
   *  `// week0:startHide` / `// week0:endHide` regions from view
   *  (content stays in the model for the compiler). */
  hideWeek0Regions?: MonacoEditorProps["hideWeek0Regions"];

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
  /** Hide the Format button in the toolbar. Practice uses this. */
  hideFormat?: boolean;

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
    ReplayController | undefined
  >(undefined);
  // Shell-owned audio element for replay. Mounted once (via the JSX
  // tree) when `props.recording` is set so the controller is live and
  // ReplayControls isn't disabled even before the student opens the
  // replay tab. The ReplayEditorPane later calls
  // `controller.swapSink(new MonacoFileSink(...))` when its Monaco
  // mounts.
  let replayAudioEl: HTMLAudioElement | undefined;

  // Client-only mount gate — SSR'd Run buttons with dead onClick cause
  // e2e clicks that land before hydration to silently no-op.
  const [mounted, setMounted] = createSignal(false);
  onMount(() => setMounted(true));

  // Build the controller as soon as `props.recording` and the audio
  // element are both available. Fires `onReplayReady` so callers
  // (dev/record.tsx) see the same controller instance.
  const initReplayHost = () => {
    if (!props.recording || !replayAudioEl) return;
    const controller = createReplayController({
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
            hideWeek0Regions={props.hideWeek0Regions}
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

  const isMobile = useIsMobile();
  const storageKey = () =>
    isMobile() ? `${props.layoutStorageKey}:mobile` : props.layoutStorageKey;

  const [layout, setLayout] = createPersistedLayout(storageKey, () =>
    props.rebuildLayout(),
  );

  // Split a Replay stack off the bottom of the editor stack when a
  // recording is present. Gate on `Boolean(props.recording)` so the
  // effect fires only on the presence/absence transition — never on
  // every `setLayout(...)` call during a splitter drag (previously
  // this starved the resize loop by walking the tree 60×/sec).
  //
  // When the recording unsets, strip the stale `replay-editor` tab so
  // navigating from a recorded lesson to a plain one doesn't leave a
  // ghost tab in the persisted layout.
  createEffect(
    on(
      () => Boolean(props.recording),
      (hasRec) => {
        if (hasRec) {
          const current = layout();
          const owning = findStackContainingTab(current, "replay-editor");
          if (owning) {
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
          return;
        }
        // No recording — remove any lingering `replay-editor` tab.
        const current = layout();
        const owning = findStackContainingTab(current, "replay-editor");
        if (!owning) return;
        setLayout(
          normalizeLayout(removeTab(current, owning.id, "replay-editor")),
        );
      },
    ),
  );

  // When the running program asks for stdin for the first time, split
  // a new "Input" stack off the Output stack. Same `on` gate as above:
  // we only want to split on the stdin-opens transition, not every
  // layout tick during a drag.
  createEffect(
    on(
      () => store.stdinOpen(),
      (open) => {
        if (!open) return;
        const current = layout();
        if (findStackContainingTab(current, "stdin")) return;
        const outputStack = findStackContainingTab(current, "output");
        if (!outputStack) return;
        const next = splitStackWithTab(
          current,
          outputStack.id,
          "stdin",
          "bottom",
        );
        if (next !== current) setLayout(next);
      },
    ),
  );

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

  const layoutControl = {
    resetLayout: () => setLayout(props.rebuildLayout()),
  };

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
      <LayoutControlContext.Provider value={layoutControl}>
        <div class="flex h-full w-full min-h-0 min-w-0 flex-col overflow-hidden">
          <div class="flex min-h-7 shrink-0 items-stretch border-b border-background-offset bg-background">
            <div class="flex min-w-0 flex-1 items-center gap-3 border-r border-background-offset px-4 py-2">
              {props.toolbarLeft?.()}
            </div>
            <Show when={props.recording}>
              <div class="flex shrink-0 items-center gap-3 border-r border-background-offset px-3 py-2">
                <ReplayControls
                  controller={replayController()}
                  events={props.recording?.events}
                />
              </div>
            </Show>
            <div class="flex shrink-0 items-center gap-3 px-3 py-2">
              <button
                type="button"
                data-testid="workbench-open-layout"
                onClick={() => setLayout(openLayoutPanel(layout()))}
                title="Open the Layout tab (tree view + reset)"
                class="inline-flex items-center gap-1.5 rounded border border-background-offset px-2 py-1 text-xs text-foreground-muted hover:bg-background-offset hover:text-foreground"
              >
                Layout
              </button>
              <Show
                when={
                  props.hideFormat ? null : formatLanguageOf(store.activeFile())
                }
              >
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
      </LayoutControlContext.Provider>
    </Show>
  );
}

// Re-exports so variants can reach for the shell's own building blocks
// without reaching into unrelated siblings.
export { MarkdownPreview, activeFileMode };
