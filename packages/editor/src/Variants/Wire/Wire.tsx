import {
  createEffect,
  createMemo,
  createSignal,
  getOwner,
  onCleanup,
  onMount,
  runWithOwner,
  Show,
  type JSX,
} from "solid-js";
import {
  Workbench,
  createPersistedLayout,
  findStackContainingTab,
  focusTab,
  normalizeLayout,
  removeTab,
  splitStackWithTab,
  type PanelEntry,
  type PanelLayout,
  type PanelRegistry,
} from "@week0/workbench";
import {
  HardwareCanvas,
  DEVICES,
  computeContentBounds,
  fromJSON,
  toJSON,
  type Camera,
  type Circuit,
  type WireMenuAction,
} from "@week0/hardware";
import { ActionsMenu, HoverCard } from "@week0/ui";
import { AiOutlineClose } from "solid-icons/ai/AiOutlineClose";
import {
  EventDispatcher,
  NullFileSink,
  ReplayEngine,
  type WireSink,
} from "@week0/events";
import { ReplayControls } from "../../Panels/ReplayControls";
import { createReplayClock } from "../../replay/ReplayClock";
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
    recording?: string;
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
  const [replayController, setReplayController] = createSignal<
    ReplayController | undefined
  >(undefined);
  // The engine is spun up the first time `props.recording` becomes
  // defined — NOT on mount. Student-facing routes populate `recording`
  // asynchronously (R2 fetch after mount), so an `onMount` gate would
  // permanently skip setup. `createEffect` catches the transition; the
  // `initialized` flag makes it a one-shot so EditStage re-renders
  // (which change the `recording` object literal's identity on every
  // `events()` update) can't double-build.
  //
  // `bindAudioToEngine` and `createAudioClock` both register
  // `onCleanup` internally. If we called them from inside this effect
  // without re-owning, those cleanups would fire on every effect re-run
  // — tearing down the audio listeners the moment a user edits an
  // event in EditStage, which is what made play/pause silently stop
  // working. `runWithOwner` reparents those cleanups to the component
  // owner so they only fire on unmount.
  const componentOwner = getOwner();
  let initialized = false;
  createEffect(() => {
    if (initialized) return;
    const rec = props.recording;
    if (!rec) return;
    initialized = true;
    console.info("[Wire-replay] engine init", {
      events: rec.events.length,
      lastEventMs: rec.events[rec.events.length - 1]?.t ?? 0,
      audioUrl: rec.audioUrl,
    });
    runWithOwner(componentOwner, () => {
      const audioEl = document.createElement("audio");
      audioEl.src = rec.audioUrl;
      audioEl.preload = "auto";
      // Hidden; the host route renders its own <ReplayTimeline> UI.
      // The element exists purely to drive the audio clock.
      audioEl.style.display = "none";
      document.body.appendChild(audioEl);

      const totalDurationMs =
        rec.events.length > 0 ? rec.events[rec.events.length - 1].t : 0;
      const clock = createReplayClock({ totalDurationMs });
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
      const controller = bindAudioToEngine(audioEl, engine, clock);
      setReplayController(controller);
      props.onReplayReady?.(controller);
      onCleanup(() => {
        audioEl.remove();
      });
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
    // Recording is its own workbench panel, separate from the live Wire
    // canvas. It's registered whenever a recording is bound, but the
    // layout starts without it — the first play click splits it in
    // next to the wire stack (see openRecordingPanel below).
    if (isReplay()) {
      entries.recording = {
        title: L().recording ?? "Recording",
        content: () => (
          <HardwareCanvas
            registry={DEVICES}
            initial={initialCircuit()}
            readonly
            externalCircuit={replayCircuit()}
            externalCamera={replayCamera()}
          />
        ),
      } satisfies PanelEntry;
    }
    return entries;
  });

  const [layout, setLayout] = createPersistedLayout(
    props.layoutStorageKey ?? "workbench:wire",
    defaultWireLayout(),
  );

  // Reactive bridge between play state and layout. Each time the
  // controller flips to `playing`, open the recording panel (no-op if
  // already present). This is the user's "playing again starts it"
  // contract — after a close, the next play reopens the panel.
  createEffect(() => {
    const c = replayController();
    if (!c) return;
    const playing = c.playing();
    console.info("[Wire-replay] playing →", playing, {
      currentMs: c.currentMs(),
      durationMs: c.durationMs(),
    });
    if (playing) openRecordingPanel();
  });

  // Auto-pause state is distinct from manual pause (the engine stops
  // at an `auto-pause` event and the student has to click Continue).
  // Log it separately so it's obvious whether a pause came from the
  // recording's authored flow or the student hitting the button.
  createEffect(() => {
    const c = replayController();
    if (!c) return;
    const ap = c.autoPaused();
    if (ap) {
      console.info("[Wire-replay] auto-pause reached", {
        currentMs: c.currentMs(),
      });
    }
  });

  // Log end-of-stream once so devs can see the student hit the end.
  createEffect(() => {
    const c = replayController();
    if (!c) return;
    const dur = c.durationMs();
    if (dur > 0 && c.currentMs() >= dur && !c.playing()) {
      console.info("[Wire-replay] reached end of recording");
    }
  });

  /** Export the current project's `hardware.json` + sibling files as
   *  individual downloads. Zipping would require fflate; a single-file
   *  download covers the common case (just the circuit). */
  const exportHardwareJson = () => {
    const json = store.vfs.read(HARDWARE_FILE);
    if (!json) {
      console.warn("[Wire] export: hardware.json missing from vfs");
      return;
    }
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "hardware.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    console.info("[Wire] exported hardware.json", { bytes: json.length });
  };

  // --- Recording panel layout helpers -------------------------------

  const RECORDING_TAB = "recording";
  const recordingTabInLayout = () =>
    findStackContainingTab(layout(), RECORDING_TAB) !== undefined;

  /** Insert the recording tab via a vertical split off whichever stack
   *  currently hosts the wire canvas. If the tab is already present we
   *  just focus it so a playing-after-hiding-behind-a-tab brings it to
   *  the front. */
  const openRecordingPanel = () => {
    const l = layout();
    const existing = findStackContainingTab(l, RECORDING_TAB);
    if (existing) {
      console.info(
        "[Wire-replay] recording panel already in layout; focusing",
        { stackId: existing.id },
      );
      setLayout(focusTab(l, RECORDING_TAB));
      return;
    }
    const target = findStackContainingTab(l, "wire");
    if (!target) {
      console.warn(
        "[Wire-replay] can't open recording panel — no wire stack found",
      );
      return;
    }
    console.info("[Wire-replay] opening recording panel via vertical split", {
      targetStackId: target.id,
    });
    setLayout(
      normalizeLayout(splitStackWithTab(l, target.id, RECORDING_TAB, "right")),
    );
  };

  const closeRecordingPanel = () => {
    const l = layout();
    const owning = findStackContainingTab(l, RECORDING_TAB);
    if (!owning) {
      console.info(
        "[Wire-replay] close requested but recording panel not in layout",
      );
      return;
    }
    // Pause the audio alongside the layout change. "Close" is a hard
    // close — not a hide — so a student hitting X and then play again
    // gets a fresh re-open rather than continuing to play against a
    // hidden canvas.
    const c = replayController();
    if (c && c.playing()) {
      console.info("[Wire-replay] pausing on close");
      c.pause();
    }
    console.info("[Wire-replay] closing recording panel", {
      stackId: owning.id,
    });
    setLayout(normalizeLayout(removeTab(l, owning.id, RECORDING_TAB)));
  };

  return (
    <div class="flex h-full min-h-0 w-full min-w-0 flex-col">
      <div class="flex min-h-7 shrink-0 items-stretch border-b border-background-offset bg-background">
        <div class="flex min-w-0 flex-1 items-center gap-3 border-r border-background-offset px-4 py-2">
          {props.toolbarLeft?.()}
        </div>
        <div class="flex shrink-0 items-center gap-3 px-4 py-2">
          <Show when={isReplay()}>
            <HoverCard
              placement="bottom"
              content={() => (
                <div class="max-w-xs">
                  Close replay panel. Playing again will start it — to hide
                  instead, just throw it behind another tab.
                </div>
              )}
            >
              {(ref) => (
                <button
                  ref={ref}
                  type="button"
                  onClick={closeRecordingPanel}
                  aria-label="Close replay panel"
                  disabled={!recordingTabInLayout()}
                  class="flex h-7 w-7 items-center justify-center rounded border border-background-offset text-foreground-muted hover:bg-background-offset hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <AiOutlineClose class="h-3.5 w-3.5" />
                </button>
              )}
            </HoverCard>
            <ReplayControls controller={replayController()} />
          </Show>
          <button
            type="button"
            data-testid="workbench-reset-layout"
            onClick={() => setLayout(defaultWireLayout())}
            title="Reset panel layout"
            class="inline-flex items-center gap-1.5 rounded border border-background-offset px-2 py-1 text-xs text-foreground-muted hover:bg-background-offset hover:text-foreground"
          >
            Reset layout
          </button>
          <button
            type="button"
            onClick={exportHardwareJson}
            title="Download hardware.json"
            class="inline-flex items-center gap-1.5 rounded border border-background-offset px-2 py-1 text-xs text-foreground-muted hover:bg-background-offset hover:text-foreground"
          >
            Export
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
