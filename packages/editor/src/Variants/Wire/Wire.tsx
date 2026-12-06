import { createMemo, createSignal, onMount, Show, type JSX } from "solid-js";
import {
  Workbench,
  createPersistedLayout,
  type PanelEntry,
  type PanelRegistry,
} from "@learnrobotics/workbench";
import {
  HardwareCanvas,
  DEVICES,
  fromJSON,
  toJSON,
  type Circuit,
  type WireMenuAction,
} from "@learnrobotics/hardware";
import { ActionsMenu } from "@learnrobotics/ui";
import { useCodeRunner } from "../CodeRunner/code-runner-store";
import { defaultWireLayout } from "./layout";

/**
 * Wire variant — lesson + hardware canvas. Nothing else.
 *
 * Circuit state lives at `hardware.json` in the project vfs. The
 * existing `ProjectPersist` layer (mounted at the lesson route) picks
 * up the write-through and saves to D1 like any other code project,
 * so Wire lessons share binding with Code/Simulate lessons that
 * declare the same `project` string.
 *
 * Must be mounted inside a `<CodeRunnerProvider>` (worker-less is
 * fine) so the store's vfs is available. Wire never touches the
 * store's Java-side signals.
 */

const BLANK_CIRCUIT_JSON = JSON.stringify({
  version: 1,
  elements: {},
  cables: {},
});

const HARDWARE_FILE = "hardware.json";

export type WireProps = {
  articleSlot?: () => JSX.Element;
  toolbarLeft?: () => JSX.Element;
  toolbarRight?: () => JSX.Element;
  layoutStorageKey?: string;
  labels?: {
    article?: string;
    wire?: string;
  };
};

export function Wire(props: WireProps) {
  const store = useCodeRunner();
  const L = () => props.labels ?? {};

  // Seed the vfs with a blank circuit the very first time this project
  // is opened in Wire. Authored starters that ship a `hardware.json`
  // skip this entirely.
  onMount(() => {
    if (!store.vfs.has(HARDWARE_FILE)) {
      store.vfs.write(HARDWARE_FILE, BLANK_CIRCUIT_JSON);
    }
  });

  // Parse the stored circuit once for the canvas's uncontrolled seed.
  // The canvas owns live state from here; `onChange` flushes serialized
  // updates back into the vfs on every user edit.
  const initialCircuit = (): Circuit => {
    const raw = store.vfs.read(HARDWARE_FILE) ?? BLANK_CIRCUIT_JSON;
    const parsed = fromJSON(raw, DEVICES);
    if (parsed.ok) return parsed.circuit;
    // Stored file is malformed (corruption, schema shift). Fall back to
    // blank — the user's next edit will overwrite the bad file.
    console.warn("[Wire] hardware.json is malformed, falling back to blank", {
      error: parsed.error,
    });
    return { version: 1, elements: {}, cables: {} };
  };

  const onCircuitChange = (next: Circuit) => {
    store.vfs.write(HARDWARE_FILE, toJSON(next));
  };

  const [wireMenuActions, setWireMenuActions] = createSignal<WireMenuAction[]>(
    [],
  );

  const registry = createMemo<PanelRegistry>(() => {
    const entries: PanelRegistry = {
      wire: {
        title: L().wire ?? "Wire",
        content: () => (
          <HardwareCanvas
            registry={DEVICES}
            initial={initialCircuit()}
            onChange={onCircuitChange}
            onWireMenuActionsChange={setWireMenuActions}
          />
        ),
        headerActions: () => (
          <Show when={wireMenuActions().length > 0}>
            <ActionsMenu
              label="Wire canvas actions"
              items={wireMenuActions().map((a) => ({
                id: a.id,
                label: a.label,
                run: a.run,
              }))}
            />
          </Show>
        ),
      },
    };
    if (props.articleSlot) {
      entries.article = {
        title: L().article ?? "Lesson",
        content: () => props.articleSlot!(),
      } satisfies PanelEntry;
    }
    return entries;
  });

  const [layout, setLayout] = createPersistedLayout(
    props.layoutStorageKey ?? "workbench:wire",
    defaultWireLayout(),
  );

  return (
    <div class="flex h-full min-h-0 w-full min-w-0 flex-col">
      <div class="flex min-h-7 shrink-0 items-stretch border-b border-background-offset bg-background">
        <div class="flex min-w-0 flex-1 items-center gap-3 border-r border-background-offset px-4 py-2">
          {props.toolbarLeft?.()}
        </div>
        <div class="flex shrink-0 items-center gap-3 px-4 py-2">
          <button
            type="button"
            data-testid="workbench-reset-layout"
            onClick={() => setLayout(defaultWireLayout())}
            title="Reset panel layout"
            class="inline-flex items-center gap-1.5 rounded border border-background-offset px-2 py-1 text-xs text-foreground-muted hover:bg-background-offset hover:text-foreground"
          >
            Reset layout
          </button>
        </div>
        <Show when={props.toolbarRight}>
          <div class="flex shrink-0 items-center gap-2 border-l border-background-offset px-4 py-2">
            {props.toolbarRight!()}
          </div>
        </Show>
      </div>
      <div class="relative min-h-0 flex-1">
        <Workbench
          layout={layout()}
          registry={registry()}
          onLayoutChange={setLayout}
        />
      </div>
    </div>
  );
}
