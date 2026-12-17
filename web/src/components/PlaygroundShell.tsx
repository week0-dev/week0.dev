// Shared editor shell for the /playground/{java,simulate} subroutes.
// Lifted out of routes/playground.tsx so the two leaf routes are thin -
// they differ only in which outer worker factory they spawn (the lean
// code-runner for java, the WPILib-bearing code-sim worker for simulate)
// and which route they navigate back to after ProjectPersist creates a
// new row. Everything else - vfs, starter persistence, toolbar, panes,
// autosave indicator - is identical.

import {
  createResource,
  createSignal,
  ErrorBoundary,
  onMount,
  Show,
  untrack,
} from "solid-js";
import type { ProjectRecord } from "@week0/db";
import { EventDispatcher } from "@week0/events";
import {
  CodeRunner,
  CodeRunnerProvider,
  useCodeRunner,
} from "@week0/editor/variants/code-runner";
import { MarkdownViewer } from "@week0/editor/variants/markdown-viewer";
import { registerAllThemes, resolvePaletteId } from "@week0/themes";
import {
  useShowAdvanced,
  useShowHiddenCodeSections,
  useTabSize,
  useTheme,
} from "@week0/db";
import { m } from "~/paraglide/messages";
import { resolvePlaygroundSource, type ResolvedStarter } from "~/lib/starters";
import { PlaygroundLessonPicker } from "~/components/PlaygroundLessonPicker";
import {
  ProjectPersist,
  DRAFT_STORAGE_PREFIX,
} from "~/components/StarterPicker";
import { getUserProject } from "~/server/projects";
import { AutosaveIndicator, TabFocusIndicator } from "@week0/ui";
import { downloadBlob } from "@week0/utils";
import { ProjectFilesPanel } from "~/components/ProjectFilesPanel";
import { EditorActionsMenu } from "~/components/EditorActionsMenu";
import { ProjectArchiveMenu } from "~/components/ProjectArchiveMenu";
import { zipSync } from "fflate";

type SeededStarter = {
  files: Record<string, string>;
  activeFile: string;
};

/** Variants of the playground. Threaded through every nav so
 *  ProjectPersist's created-redirect lands back on the same subroute,
 *  and so the TopBar can distinguish lean vs. WPILib if we ever surface
 *  that in UI chrome. */
export type PlaygroundVariant = "java" | "simulate";

const ROUTE_FOR_VARIANT: Record<
  PlaygroundVariant,
  "/playground/java" | "/playground/simulate"
> = {
  java: "/playground/java",
  simulate: "/playground/simulate",
};

/** Read a locally-persisted draft for a starter. Mirrors the shape
 *  ProjectPersist writes on dirty, so a reload after unsaved edits
 *  resurrects the user's buffer instead of re-seeding from the starter. */
function loadLocalDraft(starterId: string): SeededStarter | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem(DRAFT_STORAGE_PREFIX + starterId);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed?.files || !parsed?.activeFile) return null;
    return { activeFile: parsed.activeFile, files: parsed.files };
  } catch {
    return null;
  }
}

export type PlaygroundShellProps = {
  variant: PlaygroundVariant;
  /** `new Worker(...)` factory the CodeRunnerProvider spawns on mount.
   *  The `java` variant passes `createCodeRunnerWorker`; `simulate`
   *  passes `createCodeSimWorker`. */
  createWorker: () => Worker;
  /** Starter id from `?s=`. */
  starterId: string;
  /** Project id from `?project=`, or null for a starter-only session. */
  projectId: string | null;
  navigate: (opts: {
    to: "/playground/java" | "/playground/simulate";
    search?: Record<string, string | undefined>;
    replace?: boolean;
  }) => void;
};

/** Entry: resolves the starter, loads any server-side project, and
 *  hands off to the editor shell once both are ready. Callers (the
 *  java/simulate routes) only pass URL state + a worker factory. */
export function PlaygroundShell(props: PlaygroundShellProps) {
  const [resolved] = createResource(
    () => props.starterId,
    (id) => resolvePlaygroundSource(id),
  );
  const { effectiveTheme, favoriteLight, favoriteDark } = useTheme();
  const monacoThemeName = () =>
    resolvePaletteId({
      favoriteLight: favoriteLight(),
      favoriteDark: favoriteDark(),
      effectiveKind: effectiveTheme(),
    });
  const tabSize = useTabSize();

  // Snapshot URL state at mount - later URL rewrites (ProjectPersist's
  // create redirect) must not remount the workbench.
  const initialProjectId = untrack(() => props.projectId);
  const [serverProject, setServerProject] = createSignal<ProjectRecord | null>(
    null,
  );
  const [loading, setLoading] = createSignal(initialProjectId !== null);

  onMount(async () => {
    if (!initialProjectId) return;
    try {
      const row = await getUserProject({ data: { id: initialProjectId } });
      setServerProject(row);
    } catch {
      /* fall back to starter/local draft */
    } finally {
      setLoading(false);
    }
  });

  return (
    <Show
      when={resolved()}
      fallback={
        <div class="mx-auto max-w-2xl px-6 py-16 text-center">
          <p class="text-sm text-foreground-muted">
            Project "{props.starterId}" not found.
          </p>
          <button
            type="button"
            onClick={() =>
              props.navigate({
                to: ROUTE_FOR_VARIANT[props.variant],
                search: {},
              })
            }
            class="mt-4 rounded border border-background-offset px-4 py-2 text-sm hover:bg-background-offset"
          >
            Back to picker
          </button>
        </div>
      }
    >
      {(res) => (
        <Show
          when={!loading()}
          fallback={
            <div class="p-6 text-sm text-foreground-muted">
              Loading project…
            </div>
          }
        >
          <ShellInner
            variant={props.variant}
            createWorker={props.createWorker}
            resolved={res()}
            initialProjectId={initialProjectId}
            initialSeed={
              serverProject()
                ? {
                    files: serverProject()!.files,
                    activeFile: serverProject()!.activeFile,
                  }
                : (loadLocalDraft(res().id) ?? {
                    files: res().files,
                    activeFile: res().activeFile,
                  })
            }
            monacoThemeName={monacoThemeName}
            tabSize={tabSize}
            navigate={props.navigate}
          />
        </Show>
      )}
    </Show>
  );
}

function ShellInner(props: {
  variant: PlaygroundVariant;
  createWorker: () => Worker;
  resolved: ResolvedStarter;
  initialProjectId: string | null;
  initialSeed: SeededStarter;
  monacoThemeName: () => string;
  tabSize: () => number;
  navigate: PlaygroundShellProps["navigate"];
}) {
  const showHiddenCode = useShowHiddenCodeSections();
  const hideWeek0Regions = () => !showHiddenCode();
  const showAdvanced = useShowAdvanced();
  const dispatcher = new EventDispatcher();
  const [savedAt, setSavedAt] = createSignal<number | null>(null);
  const [dirtyAt, setDirtyAt] = createSignal<number | null>(null);
  const [projectId, setProjectId] = createSignal<string | null>(
    props.initialProjectId,
  );
  const routePath = ROUTE_FOR_VARIANT[props.variant];

  const onCreated = (id: string) => {
    setProjectId(id);
    props.navigate({
      to: routePath,
      search: { s: props.resolved.id, project: id },
      replace: true,
    });
  };

  return (
    <ErrorBoundary
      fallback={(err, reset) => (
        <div class="p-6 text-sm">
          <div class="font-mono text-diagnostic-error">
            Workbench crashed:{" "}
            {err instanceof Error ? err.message : String(err)}
          </div>
          <pre class="mt-3 max-h-96 overflow-auto whitespace-pre-wrap text-xs text-foreground-muted">
            {err instanceof Error ? err.stack : String(err)}
          </pre>
          <button
            type="button"
            onClick={reset}
            class="mt-3 rounded border border-background-offset px-3 py-1 text-xs"
          >
            retry
          </button>
        </div>
      )}
    >
      <CodeRunnerProvider
        starter={props.initialSeed}
        createWorker={props.createWorker}
      >
        <ProjectPersist
          starterId={props.resolved.id}
          starterTitle={props.resolved.title}
          projectId={projectId()}
          onCreated={onCreated}
          onSaved={setSavedAt}
          onDirty={setDirtyAt}
        />
        <Show
          when={props.resolved.language === "markdown"}
          fallback={
            <CodeRunner
              monacoTheme={props.monacoThemeName}
              tabSize={props.tabSize}
              hideWeek0Regions={hideWeek0Regions}
              registerThemes={registerAllThemes}
              dispatcher={dispatcher}
              showAdvanced={showAdvanced}
              toolbarLeft={() => (
                <ProjectArchiveMenu
                  title={props.resolved.title}
                  mode="playground"
                />
              )}
              toolbarRight={() => (
                <ExportButton starterId={props.resolved.id} />
              )}
              editorActions={() => (
                <>
                  <AutosaveIndicator savedAt={savedAt()} dirtyAt={dirtyAt()} />
                  <TabFocusModeChip />
                  <EditorActionsMenu starter={props.resolved} />
                </>
              )}
              filesSlot={() => <ProjectFilesPanel />}
              articleSlot={() => (
                <PlaygroundLessonPicker
                  storageKey={`workbench:playground:${props.variant}:selected-lesson`}
                />
              )}
              layoutStorageKey={`workbench:playground:${props.variant}:java`}
              labels={{
                article: "Lesson",
                run: m.playground_run(),
                compiling: m.playground_compiling(),
                running: m.playground_running(),
                loadingEditor: m.playground_loading_editor(),
                enterEditor: m.playground_enter_editor(),
              }}
            />
          }
        >
          <MarkdownViewer
            monacoTheme={props.monacoThemeName}
            tabSize={props.tabSize}
            hideWeek0Regions={hideWeek0Regions}
            registerThemes={registerAllThemes}
            dispatcher={dispatcher}
            toolbarLeft={() => (
              <ProjectArchiveMenu
                title={props.resolved.title}
                mode="playground"
              />
            )}
            toolbarRight={() => <ExportButton starterId={props.resolved.id} />}
            editorActions={() => (
              <>
                <AutosaveIndicator savedAt={savedAt()} dirtyAt={dirtyAt()} />
                <TabFocusModeChip />
                <EditorActionsMenu starter={props.resolved} />
              </>
            )}
            filesSlot={() => <ProjectFilesPanel />}
            articleSlot={() => (
              <PlaygroundLessonPicker
                storageKey={`workbench:playground:${props.variant}:selected-lesson`}
              />
            )}
            layoutStorageKey={`workbench:playground:${props.variant}:markdown-viewer`}
            labels={{
              article: "Lesson",
              loadingEditor: m.playground_loading_editor(),
              enterEditor: m.playground_enter_editor(),
            }}
          />
        </Show>
      </CodeRunnerProvider>
    </ErrorBoundary>
  );
}

function TabFocusModeChip() {
  const store = useCodeRunner();
  return <TabFocusIndicator enabled={store.tabFocusMode()} />;
}

function ExportButton(props: { starterId: string }) {
  const store = useCodeRunner();
  const onExport = () => {
    const files = store.files();
    const encoder = new TextEncoder();
    const zipInput: Record<string, Uint8Array> = {};
    for (const [path, content] of Object.entries(files)) {
      const normalized = path.replace(/^\/+/, "");
      zipInput[`${props.starterId}/${normalized}`] = encoder.encode(content);
    }
    const zipped = zipSync(zipInput, { level: 6 });
    const bytes = new Uint8Array(zipped.byteLength);
    bytes.set(zipped);
    downloadBlob(
      new Blob([bytes], { type: "application/zip" }),
      `${props.starterId}.zip`,
    );
  };
  return (
    <button
      type="button"
      onClick={onExport}
      class="rounded border border-background-offset px-2 py-0.5 text-[11px] hover:bg-background-offset"
    >
      Export
    </button>
  );
}
