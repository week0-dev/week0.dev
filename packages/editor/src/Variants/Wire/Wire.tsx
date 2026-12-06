import {
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  Show,
  type JSX,
} from "solid-js";
import {
  Workbench,
  createPersistedLayout,
  type PanelEntry,
  type PanelRegistry,
} from "@learnrobotics/workbench";
import {
  HardwareCanvas,
  DEVICES,
  computeContentBounds,
  fromJSON,
  toJSON,
  type Camera,
  type Circuit,
  type WireMenuAction,
} from "@learnrobotics/hardware";
import { ActionsMenu } from "@learnrobotics/ui";
import {
  EventDispatcher,
  NullFileSink,
  ReplayEngine,
  type WireSink,
} from "@learnrobotics/events";
import { createAudioClock } from "../../replay/AudioClock";
import { bindAudioToEngine } from "../../replay/audio-plumbing";
import type { ReplayController } from "../../replay/useReplayHost";
import type { RecordingPlayback } from "../_shared/types";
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
  /** Fires AFTER the vfs write, with the serialized circuit string.
   *  Admin recorder uses this to emit `wire:set-circuit` events into a
   *  dispatcher. Not called during replay. */
  onCircuitChange?: (circuitJson: string) => void;
  /** Fires on every user-initiated pan/zoom. Passed straight through
   *  from `HardwareCanvas.onCameraChange`. Not called during replay. */
  onCameraChange?: (view: Camera) => void;
  /** When set, the canvas is readonly, the circuit is driven by the
   *  replay engine applying `wire:set-circuit` snapshots, and the camera
   *  is driven by `wire:set-view` events. The canvas's own pan/zoom
   *  handlers no-op in this mode so the student can't desync the view
   *  from the author's. */
  recording?: RecordingPlayback;
  /** Called once with the `ReplayController` when `recording` is set.
   *  Student-facing routes use this to drive a `<ReplayTimeline>`. */
  onReplayReady?: (controller: ReplayController) => void;
};

export function Wire(props: WireProps) {
  const store = useCodeRunner();
  const L = () => props.labels ?? {};
  const isReplay = () => props.recording !== undefined;

  // Seed the vfs with a blank circuit the very first time this project
  // is opened in Wire. Skip during replay — the canvas is driven from
  // outside and we don't want to touch the student's own project vfs.
  onMount(() => {
    if (isReplay()) return;
    if (!store.vfs.has(HARDWARE_FILE)) {
      store.vfs.write(HARDWARE_FILE, BLANK_CIRCUIT_JSON);
    }
  });

  // Parse the stored circuit once for the canvas's uncontrolled seed.
  // The canvas owns live state from here; `onChange` flushes serialized
  // updates back into the vfs on every user edit. During replay this
  // seed only matters pre-first-snapshot; after the engine's first
  // `setCircuit` call it's replaced by the reactive `externalCircuit`.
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

  const handleCircuitChange = (next: Circuit) => {
    if (isReplay()) return; // guard: canvas is readonly, this shouldn't fire
    const json = toJSON(next);
    store.vfs.write(HARDWARE_FILE, json);
    props.onCircuitChange?.(json);
  };

  const handleCameraChange = (next: Camera) => {
    if (isReplay()) return;
    props.onCameraChange?.(next);
  };

  // Replay plumbing. All signals + engine construction are gated on
  // `isReplay()`; non-recording mounts skip the whole block so the
  // audio element + rAF loop in `createAudioClock` only exist for
  // actual playback.
  const [replayCircuit, setReplayCircuit] = createSignal<Circuit | undefined>(
    undefined,
  );
  const [replayCamera, setReplayCamera] = createSignal<Camera | undefined>(
    undefined,
  );
  let audioEl: HTMLAudioElement | undefined;
  onMount(() => {
    if (!isReplay()) return;
    const rec = props.recording!;
    audioEl = document.createElement("audio");
    audioEl.src = rec.audioUrl;
    audioEl.preload = "auto";
    // Hidden; the host route renders its own <ReplayTimeline> UI.
    // The element exists purely to drive the audio clock.
    audioEl.style.display = "none";
    document.body.appendChild(audioEl);

    const clock = createAudioClock(audioEl);
    const overlayDispatcher = new EventDispatcher();
    overlayDispatcher.setTrace(false);
    const wireSink: WireSink = {
      setCircuit: (json) => {
        const parsed = fromJSON(json, DEVICES);
        if (!parsed.ok) {
          console.warn(
            "[Wire] replay: wire:set-circuit payload rejected",
            parsed.error,
          );
          return;
        }
        setReplayCircuit(parsed.circuit);
      },
      setView: (v) => {
        setReplayCamera({ x: v.x, y: v.y, w: v.w, h: v.h });
      },
    };
    const engine = new ReplayEngine({
      events: rec.events,
      sink: new NullFileSink(),
      clock,
      wireSink,
      onHighlight: (e) => overlayDispatcher.emit(e),
      onHighlightClear: (e) => overlayDispatcher.emit(e),
    });
    // If the event stream has no `wire:set-view` before t=0, seed the
    // camera with `computeContentBounds` of the first circuit snapshot
    // so the student doesn't open to an empty default viewport.
    const firstCircuit = rec.events.find(
      (e) => e.type === "wire:set-circuit",
    );
    if (firstCircuit && firstCircuit.type === "wire:set-circuit") {
      const parsed = fromJSON(firstCircuit.circuit, DEVICES);
      if (parsed.ok) {
        setReplayCamera(computeContentBounds(parsed.circuit, DEVICES));
      }
    }
    const controller = bindAudioToEngine(audioEl, engine);
    props.onReplayReady?.(controller);
    onCleanup(() => {
      clock.dispose();
      engine.stop();
      audioEl?.remove();
    });
  });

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
            onChange={handleCircuitChange}
            onCameraChange={handleCameraChange}
            onWireMenuActionsChange={setWireMenuActions}
            readonly={isReplay() || undefined}
            externalCircuit={replayCircuit()}
            externalCamera={replayCamera()}
          />
        ),
        headerActions: () =>
          isReplay() ? null : (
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
