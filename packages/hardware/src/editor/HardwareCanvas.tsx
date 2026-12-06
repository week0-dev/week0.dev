import {
  For,
  Show,
  createEffect,
  createSignal,
  onCleanup,
  onMount,
  type JSX,
} from "solid-js";
import { createStore, produce, reconcile } from "solid-js/store";
import { showModal, useModal } from "@learnrobotics/ui/modal";
import { HoverCard } from "@learnrobotics/ui/hover-card";
import { useOptionalWorkbench } from "@learnrobotics/workbench/context";
import { AiOutlineUndo } from "solid-icons/ai/AiOutlineUndo";

// The rendered modal body is mounted inside <ModalManagerProvider>, so
// `useModal` is safe there. `showModal` itself is a module-level
// function that silently no-ops if no provider is mounted (e.g. inside
// a Storybook story without the decorator) — the caller can proceed
// assuming the modal will appear when available.
import type {
  Circuit,
  DeviceRegistry,
  HardwareKind,
  PinId,
  PinKind,
  Uuid,
  WorldPosition,
} from "../types.js";
import {
  DEFAULT_AUTO_LAYOUT_PARAMS,
  autoLayoutCircuit,
  autoWireCircuit,
  cableBetween,
  connectCable,
  moveElement,
  pinWorldPosition,
  placeElementWithDefaults,
  removeCable,
  removeElement,
  type AutoLayoutParams,
} from "../circuit.js";
import {
  DEFAULT_ROUTING_PARAMS,
  routeCircuit,
  type RoutingParams,
} from "../routing.js";
import { toJSON } from "../serialize.js";
import { CHROME, PIN_KIND_COLOUR } from "../caricatures/palette.js";
import {
  CircuitPreview,
  computeContentBounds,
  type Camera,
  type ElementContextMenuEvent,
} from "../caricatures/CircuitPreview.jsx";
import { Palette } from "./Palette.jsx";

const PIN_KIND_LABEL: Record<PinKind, string> = {
  power: "Power",
  ground: "Ground",
  can: "CAN",
  pwm: "PWM",
  motor: "Motor Power",
  signal: "Signal",
};

export type WireMenuAction = {
  id: string;
  label: string;
  run: () => void;
  destructive?: boolean;
};

export interface HardwareCanvasProps {
  registry: DeviceRegistry;
  /**
   * Seed circuit. Copied into local state on mount; parent-driven
   * updates after mount are not reflected (v0 — add store sync later
   * if lessons need to drive edits).
   */
  initial?: Circuit;
  /**
   * Fires on every user-initiated edit (place, drag, config, flip,
   * delete). Does NOT fire from the internal auto-routing loop, so
   * subscribers can safely persist without being woken up by routing
   * output.
   */
  onChange?: (next: Circuit) => void;
  /**
   * Fires on every user-initiated camera change (pan gesture end, zoom
   * step, snap-to-fit). Does NOT fire from the mount-time seed or
   * replay-driven `externalCamera` reassignments. Admin recorder uses
   * this to emit `wire:set-view` events; regular lessons don't need it.
   */
  onCameraChange?: (next: Camera) => void;
  /**
   * Replay-driven circuit. When set, the canvas re-syncs its local
   * store to this value on every change. Combined with `readonly`, this
   * is how the replay engine's `WireSink.setCircuit` drives the canvas
   * during playback: parent parses the event's JSON into a `Circuit`
   * and reassigns this prop.
   */
  externalCircuit?: Circuit;
  /**
   * Replay-driven camera. When set, overrides the internal camera
   * signal and disables user pan/zoom. Paired with `wire:set-view`
   * events for playback.
   */
  externalCamera?: Camera;
  /**
   * When true, blocks every user-initiated edit and camera change.
   * The canvas is a passive display surface — only `externalCircuit` /
   * `externalCamera` reassignments change what's on screen.
   */
  readonly?: boolean;
  /**
   * Called once on mount with the canvas-level actions (auto-wire,
   * auto-arrange, configure, copy hardware.json, delete-all variants).
   * Hosts render these in a tab-header dropdown; the same list drives
   * the background right-click menu internally, so both surfaces stay
   * in sync without duplicating action wiring.
   */
  onWireMenuActionsChange?: (actions: WireMenuAction[]) => void;
}

interface MenuState {
  target:
    | { kind: "element"; id: Uuid }
    | { kind: "cable"; id: Uuid }
    | { kind: "background" };
  screen: { x: number; y: number };
}

export function HardwareCanvas(props: HardwareCanvasProps) {
  const seedCircuit = props.initial ?? { version: 1, elements: {}, cables: {} };
  const [circuit, setCircuit] = createStore<Circuit>(seedCircuit);
  const [armed, setArmed] = createSignal<HardwareKind | undefined>(undefined);
  const [menu, setMenu] = createSignal<MenuState | undefined>(undefined);
  const [hoveredCableId, setHoveredCableId] = createSignal<Uuid | undefined>();
  const [paletteOpen, setPaletteOpen] = createSignal(true);
  const [layoutParams, setLayoutParams] =
    createSignal<AutoLayoutParams>(loadLayoutParams());
  const [routingParams, setRoutingParams] =
    createSignal<RoutingParams>(loadRoutingParams());
  const updateRoutingParams = (next: RoutingParams) => {
    setRoutingParams(next);
    saveRoutingParams(next);
    // Routing params don't change device positions, but they change
    // how libavoid lays wires — re-route so the user sees the effect.
    scheduleRoute();
  };
  // Fallback floating-panel open state — used when there's no
  // ambient <Workbench> ancestor (Storybook without the decorator,
  // standalone embeds). When inside a Workbench, panel visibility is
  // driven by the layout, not this signal.
  const [paramsPanelOpen, setParamsPanelOpen] = createSignal(false);
  const updateLayoutParams = (next: AutoLayoutParams) => {
    setLayoutParams(next);
    saveLayoutParams(next);
  };

  const workbench = useOptionalWorkbench();
  const PARAMS_PANEL_ID = "hardware.autoLayoutParams";
  // Register the dev panel entry when mounted inside a Workbench. The
  // content thunk closes over our live params signals so the panel
  // always sees fresh state. On unmount we close the tab first (so a
  // persisted layout doesn't end up pointing at a dead id and
  // rendering the Workbench's "No panel registered" fallback next
  // session), then unregister the entry.
  onMount(() => {
    if (!workbench) return;
    const dispose = workbench.registerPanel(PARAMS_PANEL_ID, {
      title: "Dev Params",
      content: () => (
        <AutoLayoutParamsPanel
          layout={layoutParams()}
          onLayoutChange={updateLayoutParams}
          routing={routingParams()}
          onRoutingChange={updateRoutingParams}
          onClose={() => workbench.closePanel(PARAMS_PANEL_ID)}
          embedded
        />
      ),
    });
    onCleanup(() => {
      workbench.closePanel(PARAMS_PANEL_ID);
      dispose();
    });
  });
  const openParamsPanel = () => {
    if (workbench) workbench.openPanel(PARAMS_PANEL_ID);
    else setParamsPanelOpen(true);
  };
  // Two-click wire tool: first pin click arms `wireDraft.from`;
  // second pin click creates the cable and clears the draft.
  // Escape or a background click cancels.
  const [wireDraft, setWireDraft] = createSignal<{ from: PinId } | undefined>();
  // Camera is owned here (not inside CircuitPreview) so it rides the
  // same recordable state stream as the circuit itself. Pause → user
  // pans → play: reassigning `camera` snaps the view back to the
  // recorded value.
  const [camera, setCamera] = createSignal<Camera>(
    computeContentBounds(seedCircuit, props.registry),
  );
  // Public getter used downstream — prefers the replay-driven
  // `externalCamera` when the host supplies one so the user can't
  // pan/zoom away from the recorded view.
  const activeCamera = () => props.externalCamera ?? camera();
  // User-initiated camera changes go through this. The mount-time
  // seed above calls `setCamera` directly, so `onCameraChange` only
  // fires for real user action (pan gesture end, wheel zoom, focus
  // button). Readonly mode drops the change on the floor.
  const userSetCamera = (next: Camera) => {
    if (props.readonly || props.externalCamera) return;
    setCamera(next);
    props.onCameraChange?.(next);
  };
  const handleFocus = () =>
    userSetCamera(computeContentBounds(circuit, props.registry));

  // Replay-driver: reconcile the local store whenever the parent
  // reassigns `externalCircuit`. Every seek on the replay engine
  // re-sets this; the store stays in sync with the recorded snapshot.
  createEffect(() => {
    const ext = props.externalCircuit;
    if (!ext) return;
    setCircuit(reconcile(ext));
  });

  // Routing scheduler. Every user edit calls `scheduleRoute()` which
  // bumps the counter; the effect runs libavoid once per tick, and if
  // further edits land during the async run it loops until stable.
  // `setCircuit` from the router itself does NOT bump the counter, so
  // the output doesn't re-trigger routing.
  const [routeTick, setRouteTick] = createSignal(0);
  let latestTick = 0;
  let inFlight = false;

  const scheduleRoute = () => setRouteTick((t) => t + 1);

  // User-edit mutator — writes to the local store AND notifies the
  // caller. Keep routing's `setCircuit(next)` writes raw so onChange
  // doesn't fire on every pathfind pass (which would thrash a
  // debounced persistence layer like ProjectPersist).
  type SetCircuit = typeof setCircuit;
  const applyUserEdit: SetCircuit = ((...args: Parameters<SetCircuit>) => {
    (setCircuit as (...a: Parameters<SetCircuit>) => void)(...args);
    props.onChange?.(circuit);
  }) as SetCircuit;

  const runRouting = async () => {
    inFlight = true;
    try {
      while (true) {
        const target = latestTick;
        try {
          const next = await routeCircuit(
            circuit,
            props.registry,
            undefined,
            routingParams(),
          );
          setCircuit(next);
        } catch (err) {
          console.error("Auto-route failed:", err);
        }
        if (latestTick === target) break;
      }
    } finally {
      inFlight = false;
    }
  };

  createEffect(() => {
    const tick = routeTick();
    if (tick === 0) return;
    latestTick = tick;
    if (inFlight) return;
    void runRouting();
  });

  const handleKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      setArmed(undefined);
      setMenu(undefined);
      setWireDraft(undefined);
    }
  };
  onMount(() => {
    window.addEventListener("keydown", handleKey);
    // Route the seeded circuit once so lessons always open with a tidy
    // layout. Skip when empty to avoid the WASM load for a blank canvas.
    if (Object.keys(circuit.cables).length > 0) scheduleRoute();
  });
  onCleanup(() => window.removeEventListener("keydown", handleKey));

  const handleBackgroundClick = (world: WorldPosition) => {
    setMenu(undefined);
    // Clicking the empty canvas cancels any in-flight wire draft —
    // keeps the gesture consistent with "click away to dismiss".
    if (wireDraft()) {
      setWireDraft(undefined);
      return;
    }
    const kind = armed();
    if (!kind) return;
    const { circuit: next } = placeElementWithDefaults(
      circuit,
      props.registry,
      kind,
      world,
    );
    applyUserEdit(next);
    // Disarm after placing so a stray click on the canvas doesn't
    // spawn a second device the user didn't ask for.
    setArmed(undefined);
    scheduleRoute();
  };

  const pinKindOf = (pin: PinId): PinKind | undefined => {
    const el = circuit.elements[pin.element];
    if (!el) return undefined;
    const def = props.registry[el.kind];
    return def?.pins.find((p) => p.id === pin.pin)?.kind;
  };

  const handlePinClick = (pin: PinId) => {
    const el = circuit.elements[pin.element];
    if ((el?.connections[pin.pin]?.length ?? 0) > 0) return;
    const draft = wireDraft();
    if (!draft) {
      setWireDraft({ from: pin });
      return;
    }
    // Same pin clicked twice — treat as cancel.
    if (draft.from.element === pin.element && draft.from.pin === pin.pin) {
      setWireDraft(undefined);
      return;
    }
    // Self-connection on the same element isn't useful (validator
    // flags it anyway). Drop it silently to keep the UX forgiving.
    if (draft.from.element === pin.element) {
      setWireDraft(undefined);
      return;
    }
    // Enforce pin-kind compatibility at the editor level: you can't
    // wire a power pin to a CAN pin, etc. Keep the draft armed so the
    // user can pick a valid target without re-clicking the start pin.
    const fromKind = pinKindOf(draft.from);
    const toKind = pinKindOf(pin);
    if (fromKind && toKind && fromKind !== toKind) return;
    // Reject a duplicate cable between the same two pins — one wire
    // is enough. Clear the draft so the user doesn't get stuck on a
    // silent no-op.
    if (cableBetween(circuit, draft.from, pin)) {
      setWireDraft(undefined);
      return;
    }
    const from = pinWorldPosition(circuit, props.registry, draft.from);
    const to = pinWorldPosition(circuit, props.registry, pin);
    if (!from || !to) {
      setWireDraft(undefined);
      return;
    }
    // Seed waypoints with a trivial L. The auto-router rebuilds them
    // immediately via scheduleRoute() below.
    const waypoints: WorldPosition[] =
      from.x === to.x || from.y === to.y
        ? [from, to]
        : [from, { x: to.x, y: from.y }, to];
    applyUserEdit(connectCable(circuit, draft.from, pin, waypoints).circuit);
    setWireDraft(undefined);
    scheduleRoute();
  };

  const handleElementConfigChange = (
    id: Uuid,
    fieldId: string,
    value: string,
  ) => {
    applyUserEdit(
      produce((c) => {
        const el = c.elements[id];
        if (!el) return;
        if (value === "") delete el.config[fieldId];
        else el.config[fieldId] = value;
      }),
    );
    // Config changes don't affect routing geometry, so no scheduleRoute.
  };

  const handleElementDragCommit = (id: Uuid, to: WorldPosition) => {
    applyUserEdit(moveElement(circuit, id, to));
    scheduleRoute();
  };

  const handleElementContextMenu = (e: ElementContextMenuEvent) => {
    setMenu({ target: { kind: "element", id: e.id }, screen: e.screen });
  };

  const handleCableContextMenu = (e: {
    id: Uuid;
    screen: { x: number; y: number };
  }) => {
    setMenu({ target: { kind: "cable", id: e.id }, screen: e.screen });
  };

  const deleteCableAction = (id: Uuid) => {
    applyUserEdit(removeCable(circuit, id));
    setMenu(undefined);
    // Removing a cable doesn't change any element position, so no
    // scheduleRoute — the remaining cables are already routed.
  };

  const handleAutoLayout = () => {
    applyUserEdit(autoLayoutCircuit(circuit, props.registry, layoutParams()));
    scheduleRoute();
  };

  const handleAutoWire = () => {
    applyUserEdit(autoWireCircuit(circuit, props.registry));
    scheduleRoute();
  };

  const handleBackgroundContextMenu = (e: {
    screen: { x: number; y: number };
  }) => {
    setMenu({ target: { kind: "background" }, screen: e.screen });
  };

  const deleteAllWiresAction = () => {
    setMenu(undefined);
    openConfirm({
      title: "Delete all wires?",
      body: "This removes every cable in the circuit. Components stay in place.",
      confirmLabel: "Delete wires",
      onConfirm: () => {
        applyUserEdit({ ...circuit, cables: {} });
        // Also detach cable refs from every element's connections map.
        setCircuit(
          produce((c) => {
            for (const el of Object.values(c.elements)) el.connections = {};
          }),
        );
      },
    });
  };

  const deleteAllComponentsAction = () => {
    setMenu(undefined);
    openConfirm({
      title: "Delete all components?",
      body: "This removes every component and every cable. The canvas will be empty.",
      confirmLabel: "Delete everything",
      onConfirm: () => {
        applyUserEdit({ version: 1, elements: {}, cables: {} });
      },
    });
  };

  const flipElement = (id: Uuid, axis: "H" | "V") => {
    applyUserEdit(
      produce((c) => {
        const el = c.elements[id];
        if (!el) return;
        if (axis === "H") el.flipH = !el.flipH;
        else el.flipV = !el.flipV;
      }),
    );
    setMenu(undefined);
    scheduleRoute();
  };

  const deleteElementAction = (id: Uuid) => {
    applyUserEdit(removeElement(circuit, id));
    setMenu(undefined);
    scheduleRoute();
  };

  const copyHardwareJson = () => {
    setMenu(undefined);
    const json = toJSON(circuit);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(json);
    }
  };

  // Single source of truth for the canvas-wide action list rendered
  // both by the background right-click menu and by the host's tab-header
  // dropdown. Closures capture live signals so a late-bound host still
  // operates on current state.
  const buildWireMenuActions = (): WireMenuAction[] => [
    {
      id: "auto-wire",
      label: "Auto-wire",
      run: () => {
        setMenu(undefined);
        handleAutoWire();
      },
    },
    {
      id: "auto-arrange",
      label: "Auto-arrange",
      run: () => {
        setMenu(undefined);
        handleAutoLayout();
      },
    },
    {
      id: "configure-auto-arrange",
      label: "Configure auto-arrange…",
      run: () => {
        setMenu(undefined);
        openParamsPanel();
      },
    },
    {
      id: "copy-hardware-json",
      label: "Copy hardware.json",
      run: copyHardwareJson,
    },
    {
      id: "delete-all-wires",
      label: "Delete all wires",
      run: deleteAllWiresAction,
      destructive: true,
    },
    {
      id: "delete-all-components",
      label: "Delete all components",
      run: deleteAllComponentsAction,
      destructive: true,
    },
  ];

  onMount(() => {
    props.onWireMenuActionsChange?.(buildWireMenuActions());
  });

  const duplicateElementAction = (id: Uuid) => {
    const source = circuit.elements[id];
    if (!source) return;
    const def = props.registry[source.kind];
    // Offset scales with element size so large bodies (PDH) don't
    // overlap their duplicate, and small ones (DC motor) don't drift
    // uselessly far.
    const offset = def ? Math.max(def.size.width, def.size.height) * 0.6 : 100;
    const { circuit: placed, id: newId } = placeElementWithDefaults(
      circuit,
      props.registry,
      source.kind,
      {
        x: source.position.x + offset,
        y: source.position.y + offset,
      },
    );
    // Carry orientation. Config stays fresh — `placeElementWithDefaults`
    // just allocated a new next-free CAN ID, so copying the source's
    // config would reintroduce conflicts.
    const next: Circuit = {
      ...placed,
      elements: {
        ...placed.elements,
        [newId]: {
          ...placed.elements[newId]!,
          ...(source.flipH ? { flipH: true } : {}),
          ...(source.flipV ? { flipV: true } : {}),
        },
      },
    };
    applyUserEdit(next);
    setMenu(undefined);
    scheduleRoute();
  };

  // Readonly / replay mode: strip all editor chrome and let the
  // raw CircuitPreview fill the panel. The camera and circuit are
  // controlled from outside via `externalCamera` / `externalCircuit`.
  // No palette, no undo, no wire-menu — the student is watching, not
  // editing.
  if (props.readonly) {
    return (
      <div
        data-role="hardware-canvas-readonly"
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: CHROME.surface,
        }}
      >
        <div
          style={{ flex: 1, position: "relative", "pointer-events": "none" }}
        >
          <CircuitPreview
            circuit={circuit}
            registry={props.registry}
            camera={activeCamera()}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      data-role="hardware-builder"
      style={{
        display: "flex",
        "flex-direction": "row",
        width: "100%",
        height: "100%",
        background: CHROME.surface,
      }}
    >
      <Show when={paletteOpen()}>
        <Palette
          registry={props.registry}
          armed={armed()}
          onPick={(kind) =>
            setArmed((prev) => (prev === kind ? undefined : kind))
          }
        />
      </Show>
      <div style={{ flex: 1, position: "relative" }}>
        <CircuitPreview
          circuit={circuit}
          registry={props.registry}
          camera={activeCamera()}
          onCameraChange={userSetCamera}
          onBackgroundClick={handleBackgroundClick}
          backgroundCursor={armed() || wireDraft() ? "crosshair" : undefined}
          onElementDragCommit={handleElementDragCommit}
          onElementContextMenu={handleElementContextMenu}
          onElementConfigChange={handleElementConfigChange}
          onHoverCableChange={setHoveredCableId}
          onCableContextMenu={handleCableContextMenu}
          onBackgroundContextMenu={handleBackgroundContextMenu}
          focusedPin={wireDraft()?.from}
          onPinClick={handlePinClick}
        />
        <HamburgerButton
          open={paletteOpen()}
          onToggle={() => setPaletteOpen((o) => !o)}
        />
        <WireInfoBar
          circuit={circuit}
          registry={props.registry}
          hoveredCableId={hoveredCableId()}
          wireDraft={wireDraft()}
          armed={armed()}
        />
        <div
          style={{
            position: "absolute",
            bottom: "12px",
            right: "12px",
            display: "flex",
            "flex-direction": "row",
            gap: "8px",
          }}
        >
          <HoverCard content={() => <span>Auto-wire</span>}>
            {(ref) => (
              <AutoWireButton
                onWire={handleAutoWire}
                ref={ref as (el: HTMLButtonElement) => void}
              />
            )}
          </HoverCard>
          <HoverCard content={() => <span>Auto-arrange</span>}>
            {(ref) => (
              <AutoLayoutButton
                onLayout={handleAutoLayout}
                ref={ref as (el: HTMLButtonElement) => void}
              />
            )}
          </HoverCard>
          <HoverCard content={() => <span>Snap to fit</span>}>
            {(ref) => (
              <FocusButton
                onFocus={handleFocus}
                ref={ref as (el: HTMLButtonElement) => void}
              />
            )}
          </HoverCard>
        </div>
        <Show when={paramsPanelOpen()}>
          <AutoLayoutParamsPanel
            layout={layoutParams()}
            onLayoutChange={updateLayoutParams}
            routing={routingParams()}
            onRoutingChange={updateRoutingParams}
            onClose={() => setParamsPanelOpen(false)}
          />
        </Show>
        <Show when={menu()}>
          {(m) => {
            const target = m().target;
            const actions = (() => {
              if (target.kind === "element") {
                const el = circuit.elements[target.id];
                const def = el ? props.registry[el.kind] : undefined;
                const flippable = def?.flippable !== false;
                const out: ContextMenuAction[] = [
                  {
                    label: "Duplicate",
                    run: () => duplicateElementAction(target.id),
                  },
                ];
                if (flippable) {
                  out.push(
                    {
                      label: "Flip Horizontal",
                      run: () => flipElement(target.id, "H"),
                    },
                    {
                      label: "Flip Vertical",
                      run: () => flipElement(target.id, "V"),
                    },
                  );
                }
                out.push({
                  label: "Delete",
                  run: () => deleteElementAction(target.id),
                  destructive: true,
                });
                return out;
              }
              if (target.kind === "cable") {
                return [
                  {
                    label: "Delete Wire",
                    run: () => deleteCableAction(target.id),
                    destructive: true,
                  },
                ];
              }
              return buildWireMenuActions().map<ContextMenuAction>((a) => ({
                label: a.label,
                run: a.run,
                destructive: a.destructive,
              }));
            })();
            return (
              <ContextMenu
                x={m().screen.x}
                y={m().screen.y}
                onClose={() => setMenu(undefined)}
                actions={actions}
              />
            );
          }}
        </Show>
      </div>
    </div>
  );
}

function WireInfoBar(props: {
  circuit: Circuit;
  registry: DeviceRegistry;
  hoveredCableId: Uuid | undefined;
  wireDraft: { from: PinId } | undefined;
  armed: HardwareKind | undefined;
}) {
  const describe = (
    element: Uuid,
    pin: string,
  ): { text: string; kind: PinKind | undefined } => {
    const el = props.circuit.elements[element];
    if (!el) return { text: `${element.slice(0, 6)}.${pin}`, kind: undefined };
    const def = props.registry[el.kind];
    const pinDef = def?.pins.find((p) => p.id === pin);
    const deviceLabel = def?.displayName ?? el.kind;
    const canId = el.config.canId;
    const suffix = canId ? ` #${canId}` : "";
    return {
      text: `${deviceLabel}${suffix} · ${pinDef?.label ?? pin}`,
      kind: pinDef?.kind,
    };
  };
  // Priority order: wire-draft > placing > cable hover. Each in-progress
  // gesture shadows the passive hover readout so showing an unrelated
  // cable's info while the user is drafting / placing would be noise.
  const content = () => {
    const draft = props.wireDraft;
    if (draft) {
      const from = describe(draft.from.element, draft.from.pin);
      const kind: PinKind = from.kind ?? "signal";
      return {
        mode: "draft" as const,
        text: from.text,
        signalKind: kind,
        signalLabel: PIN_KIND_LABEL[kind],
      };
    }
    const armed = props.armed;
    if (armed) {
      const def = props.registry[armed];
      return {
        mode: "placing" as const,
        deviceLabel: def?.displayName ?? armed,
      };
    }
    const id = props.hoveredCableId;
    if (!id) return undefined;
    const cable = props.circuit.cables[id];
    if (!cable) return undefined;
    const left = describe(cable.left.element, cable.left.pin);
    const right = describe(cable.right.element, cable.right.pin);
    const signalKind: PinKind = left.kind ?? right.kind ?? "signal";
    return {
      mode: "hover" as const,
      left: left.text,
      right: right.text,
      signalKind,
      signalLabel: PIN_KIND_LABEL[signalKind],
    };
  };
  return (
    <Show when={content()}>
      {(info) => (
        <div
          style={{
            position: "absolute",
            bottom: "12px",
            left: "50%",
            transform: "translateX(-50%)",
            padding: "6px 14px",
            background: CHROME.surfaceOffset,
            border: `1px solid ${CHROME.border}`,
            "border-radius": "6px",
            color: CHROME.text,
            "font-family": "sans-serif",
            "font-size": "12px",
            "pointer-events": "none",
            "box-shadow": "0 4px 12px rgba(0,0,0,0.35)",
            "white-space": "nowrap",
          }}
        >
          {(() => {
            const i = info();
            if (i.mode === "draft") {
              return (
                <>
                  Drawing a wire from <strong>{i.text}</strong>
                  {" — "}
                  <span
                    style={{
                      color:
                        PIN_KIND_COLOUR[i.signalKind as never] ?? CHROME.text,
                    }}
                  >
                    {i.signalLabel}
                  </span>
                  . Click another pin to finish, Esc to cancel.
                </>
              );
            }
            if (i.mode === "placing") {
              return (
                <>
                  Placing <strong>{i.deviceLabel}</strong>. Click to drop it,
                  Esc to cancel.
                </>
              );
            }
            return (
              <>
                Wire connects <strong>{i.left}</strong> with{" "}
                <strong>{i.right}</strong> using{" "}
                <span
                  style={{
                    color:
                      PIN_KIND_COLOUR[i.signalKind as never] ?? CHROME.text,
                  }}
                >
                  {i.signalLabel}
                </span>
              </>
            );
          })()}
        </div>
      )}
    </Show>
  );
}

function HamburgerButton(props: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={props.onToggle}
      aria-label={
        props.open ? "Hide component palette" : "Show component palette"
      }
      aria-expanded={props.open}
      title={props.open ? "Hide palette" : "Show palette"}
      style={{
        ...CHROME_BUTTON_STYLE,
        position: "absolute",
        top: "12px",
        left: "12px",
      }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <Show
          when={props.open}
          fallback={
            <>
              <path d="M 3 5 H 17" />
              <path d="M 3 10 H 17" />
              <path d="M 3 15 H 17" />
            </>
          }
        >
          <path d="M 5 5 L 15 15" />
          <path d="M 15 5 L 5 15" />
        </Show>
      </svg>
    </button>
  );
}

const CHROME_BUTTON_STYLE = {
  width: "40px",
  height: "40px",
  padding: "0",
  display: "flex",
  "align-items": "center",
  "justify-content": "center",
  background: CHROME.surfaceOffset,
  border: `1px solid ${CHROME.border}`,
  "border-radius": "6px",
  "box-shadow": "0 4px 12px rgba(0,0,0,0.35)",
  color: CHROME.text,
  cursor: "pointer",
} as const;

function FocusButton(props: {
  onFocus: () => void;
  ref?: (el: HTMLButtonElement) => void;
}) {
  return (
    <button
      ref={props.ref}
      type="button"
      onClick={props.onFocus}
      aria-label="Snap camera to fit all devices"
      style={CHROME_BUTTON_STYLE}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M 4 7 V 4 H 7" />
        <path d="M 13 4 H 16 V 7" />
        <path d="M 16 13 V 16 H 13" />
        <path d="M 7 16 H 4 V 13" />
        <circle cx="10" cy="10" r="2" />
      </svg>
    </button>
  );
}

interface ConfirmOptions {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
}

/**
 * Open a site-level confirmation modal via `@learnrobotics/ui`'s
 * `ModalManagerProvider`. No-ops (with a console warning) when no
 * provider is mounted — e.g. a Storybook story that omits the
 * decorator. In that case the destructive action is silently dropped,
 * which is safer than a reflex bare-`window.confirm` fallback.
 */
function openConfirm(opts: ConfirmOptions): void {
  showModal(() => <ConfirmModal {...opts} />, { size: "sm" });
}

function ConfirmModal(props: ConfirmOptions) {
  const modal = useModal();
  const cancel = () => modal.close();
  const confirm = () => {
    props.onConfirm();
    modal.close();
  };
  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        gap: "6px",
        padding: "12px",
        "font-family": "sans-serif",
      }}
    >
      <div
        style={{
          "font-size": "14px",
          "font-weight": "600",
          color: CHROME.text,
        }}
      >
        {props.title}
      </div>
      <div style={{ "font-size": "12px", color: CHROME.textMuted }}>
        {props.body}
      </div>
      <div
        style={{
          display: "flex",
          "flex-direction": "row",
          gap: "6px",
          "justify-content": "flex-end",
          "margin-top": "4px",
        }}
      >
        <button
          type="button"
          onClick={cancel}
          style={{
            padding: "4px 10px",
            background: "transparent",
            border: `1px solid ${CHROME.border}`,
            "border-radius": "4px",
            color: CHROME.text,
            cursor: "pointer",
            "font-size": "12px",
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={confirm}
          style={{
            padding: "4px 10px",
            background: CHROME.danger,
            border: `1px solid ${CHROME.danger}`,
            "border-radius": "4px",
            color: CHROME.surface,
            cursor: "pointer",
            "font-size": "12px",
            "font-weight": "600",
          }}
        >
          {props.confirmLabel}
        </button>
      </div>
    </div>
  );
}

function AutoWireButton(props: {
  onWire: () => void;
  ref?: (el: HTMLButtonElement) => void;
}) {
  return (
    <button
      ref={props.ref}
      type="button"
      onClick={props.onWire}
      aria-label="Auto-wire obvious connections"
      style={CHROME_BUTTON_STYLE}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="4" cy="10" r="1.5" />
        <circle cx="16" cy="10" r="1.5" />
        <path d="M 5.5 10 H 9 V 5 H 11 V 15 H 14.5" />
      </svg>
    </button>
  );
}

function AutoLayoutButton(props: {
  onLayout: () => void;
  ref?: (el: HTMLButtonElement) => void;
}) {
  return (
    <button
      ref={props.ref}
      type="button"
      onClick={props.onLayout}
      aria-label="Auto-arrange components into columns"
      style={CHROME_BUTTON_STYLE}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="4" height="6" rx="1" />
        <rect x="3" y="11" width="4" height="6" rx="1" />
        <rect x="13" y="3" width="4" height="6" rx="1" />
        <rect x="13" y="11" width="4" height="6" rx="1" />
        <path d="M 7 6 H 13" />
        <path d="M 7 14 H 13" />
      </svg>
    </button>
  );
}

interface ContextMenuAction {
  label: string;
  run: () => void;
  destructive?: boolean;
}

function ContextMenu(props: {
  x: number;
  y: number;
  actions: ContextMenuAction[];
  onClose: () => void;
}) {
  let root!: HTMLDivElement;
  const onDocClick = (e: MouseEvent) => {
    if (root && !root.contains(e.target as Node)) props.onClose();
  };
  onMount(() => document.addEventListener("mousedown", onDocClick));
  onCleanup(() => document.removeEventListener("mousedown", onDocClick));
  return (
    <div
      ref={(el) => (root = el)}
      style={{
        position: "fixed",
        left: `${props.x}px`,
        top: `${props.y}px`,
        "min-width": "160px",
        background: CHROME.surfaceOffset,
        border: `1px solid ${CHROME.border}`,
        "border-radius": "6px",
        "box-shadow": "0 8px 24px rgba(0,0,0,0.35)",
        padding: "4px",
        "font-family": "sans-serif",
        "font-size": "12px",
        "z-index": 50,
      }}
      role="menu"
    >
      <For each={props.actions}>
        {(action) => (
          <button
            type="button"
            onClick={action.run}
            style={{
              display: "block",
              width: "100%",
              padding: "6px 10px",
              background: "transparent",
              border: "none",
              color: action.destructive ? CHROME.danger : CHROME.text,
              "font-weight": action.destructive ? "bolder" : "normal",
              "text-align": "left",
              cursor: "pointer",
              "border-radius": "4px",
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.background = action.destructive
                ? CHROME.hoverDanger
                : CHROME.hoverNeutral)
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.background = "transparent")
            }
            role="menuitem"
          >
            {action.label}
          </button>
        )}
      </For>
    </div>
  );
}

// ---- Dev params panel -----------------------------------------------------

const AUTO_LAYOUT_STORAGE_KEY = "learnrobotics.hardware.autoLayout";
const ROUTING_STORAGE_KEY = "learnrobotics.hardware.routing";

function loadLayoutParams(): AutoLayoutParams {
  return loadParams(AUTO_LAYOUT_STORAGE_KEY, DEFAULT_AUTO_LAYOUT_PARAMS);
}

function saveLayoutParams(params: AutoLayoutParams): void {
  saveParams(AUTO_LAYOUT_STORAGE_KEY, params);
}

function loadRoutingParams(): RoutingParams {
  return loadParams(ROUTING_STORAGE_KEY, DEFAULT_ROUTING_PARAMS);
}

function saveRoutingParams(params: RoutingParams): void {
  saveParams(ROUTING_STORAGE_KEY, params);
}

function loadParams<T extends object>(key: string, defaults: T): T {
  if (typeof localStorage === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<T>;
    // Merge over defaults so partial / out-of-date saved blobs don't
    // break — any missing key falls back to the current default.
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function saveParams<T>(key: string, params: T): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(params));
  } catch {
    /* quota / disabled storage — nothing useful we can do here */
  }
}

const LAYOUT_FIELDS: Array<keyof AutoLayoutParams> = [
  "iterations",
  "springK",
  "pairSpringBoost",
  "repelK",
  "similarityK",
  "gravityK",
  "maxStep",
  "cool",
];

const ROUTING_FIELDS: Array<keyof RoutingParams> = [
  "shapeBufferDistance",
  "idealNudgingDistance",
  "stubLength",
  "forceDirection",
];

/**
 * Slider ranges per param. Picked to bracket the current defaults with
 * some breathing room on each side — not hard constraints, just the
 * scale the slider should feel useful on. The text field still accepts
 * values outside this range if you really want to push.
 */
const PARAM_RANGE: Record<string, { min: number; max: number; step: number }> =
  {
    // AutoLayoutParams
    iterations: { min: 50, max: 500, step: 10 },
    springK: { min: 0.001, max: 0.1, step: 0.001 },
    pairSpringBoost: { min: 0, max: 200, step: 1 },
    repelK: { min: 10_000, max: 2_000_000, step: 10_000 },
    similarityK: { min: 0, max: 2, step: 0.01 },
    gravityK: { min: 0, max: 0.02, step: 0.0001 },
    maxStep: { min: 5, max: 200, step: 1 },
    cool: { min: 0.9, max: 1, step: 0.001 },
    // RoutingParams
    shapeBufferDistance: { min: 5, max: 100, step: 1 },
    idealNudgingDistance: { min: 1, max: 60, step: 1 },
    stubLength: { min: 1, max: 60, step: 1 },
  };

function AutoLayoutParamsPanel(props: {
  layout: AutoLayoutParams;
  onLayoutChange: (next: AutoLayoutParams) => void;
  routing: RoutingParams;
  onRoutingChange: (next: RoutingParams) => void;
  onClose: () => void;
  /**
   * When `true`, the panel renders without the floating-chrome wrapper
   * (position/border/shadow) — the parent tab/pane already supplies
   * surrounding chrome. Also drops the fake tab-strip header since the
   * actual workbench tab chip does that job.
   */
  embedded?: boolean;
}) {
  const [copied, setCopied] = createSignal(false);
  let copyResetTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => {
    if (copyResetTimer) clearTimeout(copyResetTimer);
  });

  const resetAll = () => {
    props.onLayoutChange({ ...DEFAULT_AUTO_LAYOUT_PARAMS });
    props.onRoutingChange({ ...DEFAULT_ROUTING_PARAMS });
  };
  const copyJson = () => {
    const json = JSON.stringify(
      { layout: props.layout, routing: props.routing },
      null,
      2,
    );
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(json);
    }
    setCopied(true);
    if (copyResetTimer) clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => setCopied(false), 1400);
  };

  const rootStyle = props.embedded
    ? ({
        width: "100%",
        height: "100%",
        display: "flex",
        "flex-direction": "column",
        "font-family": "sans-serif",
        color: CHROME.text,
        background: CHROME.surface,
        "overflow-y": "auto",
      } as const)
    : ({
        position: "absolute",
        top: "12px",
        right: "72px",
        width: "280px",
        "max-height": "calc(100vh - 36px)",
        display: "flex",
        "flex-direction": "column",
        background: CHROME.surface,
        border: `1px solid ${CHROME.border}`,
        "border-radius": "6px",
        "box-shadow": "0 8px 24px rgba(0,0,0,0.35)",
        "font-family": "sans-serif",
        color: CHROME.text,
        "z-index": 20,
        "overflow-y": "auto",
      } as const);

  return (
    <div style={rootStyle} data-role="dev-params-panel">
      <Show when={!props.embedded}>
        <div
          style={{
            display: "flex",
            "flex-direction": "row",
            "align-items": "stretch",
            background: CHROME.surface,
            "border-bottom": `1px solid ${CHROME.border}`,
            "border-top-left-radius": "6px",
            "border-top-right-radius": "6px",
            "min-height": "28px",
            position: "sticky",
            top: "0",
            "z-index": 1,
          }}
        >
          <div
            role="tab"
            aria-selected="true"
            style={{
              display: "flex",
              "flex-direction": "row",
              "align-items": "center",
              gap: "8px",
              padding: "4px 10px",
              background: CHROME.surfaceOffset,
              color: CHROME.text,
              "font-size": "12px",
              "font-weight": "500",
              "border-bottom": `2px solid ${CHROME.accent}`,
            }}
          >
            <span>Dev Params</span>
            <button
              type="button"
              onClick={props.onClose}
              aria-label="Close tab"
              style={{
                width: "16px",
                height: "16px",
                padding: "0",
                background: "transparent",
                border: "none",
                color: CHROME.textMuted,
                cursor: "pointer",
                "font-size": "14px",
                "line-height": "16px",
                "border-radius": "3px",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = CHROME.hoverNeutral)
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              ×
            </button>
          </div>
        </div>
      </Show>
      <div
        style={{
          padding: "10px 12px",
          "font-size": "11px",
          color: CHROME.textMuted,
          "line-height": "1.45",
          "border-bottom": `1px solid ${CHROME.border}`,
        }}
      >
        Congrats! This is a dev panel for adjusting auto place. Have fun!{" "}
        <span
          style={{
            display: "block",
            "margin-top": "6px",
            color: CHROME.textSubtle,
          }}
        >
          This panel will close when the hardware editor is unmounted. Your
          configuration changes will be saved in your browser.
        </span>
      </div>

      <ParamsSection title="Auto-Arrange">
        <For each={LAYOUT_FIELDS}>
          {(key) => (
            <NumberRow
              name={key}
              value={props.layout[key]}
              defaultValue={DEFAULT_AUTO_LAYOUT_PARAMS[key]}
              onChange={(n) =>
                props.onLayoutChange({ ...props.layout, [key]: n })
              }
            />
          )}
        </For>
      </ParamsSection>

      <ParamsSection title="Wiring">
        <For each={ROUTING_FIELDS}>
          {(key) => {
            const fallback = DEFAULT_ROUTING_PARAMS[key];
            return typeof fallback === "boolean" ? (
              <BoolRow
                name={key}
                value={props.routing[key] as boolean}
                defaultValue={fallback as boolean}
                onChange={(b) =>
                  props.onRoutingChange({ ...props.routing, [key]: b })
                }
              />
            ) : (
              <NumberRow
                name={key}
                value={props.routing[key] as number}
                defaultValue={fallback as number}
                onChange={(n) =>
                  props.onRoutingChange({ ...props.routing, [key]: n })
                }
              />
            );
          }}
        </For>
      </ParamsSection>

      <div
        style={{
          display: "flex",
          "flex-direction": "row",
          gap: "6px",
          padding: "10px 12px",
          "border-top": `1px solid ${CHROME.border}`,
          position: "sticky",
          bottom: "0",
          background: CHROME.surface,
        }}
      >
        <button
          type="button"
          onClick={copyJson}
          style={{
            flex: "1",
            padding: "6px 10px",
            background: copied() ? CHROME.accentSoft : "transparent",
            border: `1px solid ${copied() ? CHROME.accent : CHROME.border}`,
            "border-radius": "4px",
            color: CHROME.text,
            cursor: "pointer",
            "font-size": "12px",
            transition: "background 120ms, border-color 120ms",
          }}
        >
          {copied() ? "Copied…" : "Copy as JSON"}
        </button>
        <button
          type="button"
          onClick={resetAll}
          style={{
            padding: "6px 10px",
            background: "transparent",
            border: `1px solid ${CHROME.border}`,
            "border-radius": "4px",
            color: CHROME.textMuted,
            cursor: "pointer",
            "font-size": "12px",
          }}
        >
          Reset
        </button>
      </div>
    </div>
  );
}

function ParamsSection(props: { title: string; children: JSX.Element }) {
  return (
    <>
      <div
        style={{
          padding: "6px 12px",
          "font-size": "10px",
          "font-weight": "600",
          "text-transform": "uppercase",
          "letter-spacing": "0.06em",
          color: CHROME.textSubtle,
          "border-bottom": `1px solid ${CHROME.border}`,
          background: CHROME.surface,
        }}
      >
        {props.title}
      </div>
      <div
        style={{
          padding: "10px 12px",
          display: "flex",
          "flex-direction": "column",
          gap: "6px",
          "border-bottom": `1px solid ${CHROME.border}`,
        }}
      >
        {props.children}
      </div>
    </>
  );
}

function ResetButton(props: { disabled: boolean; onReset: () => void }) {
  return (
    <button
      type="button"
      aria-label="Reset to default"
      title="Reset to default"
      disabled={props.disabled}
      onClick={() => {
        if (!props.disabled) props.onReset();
      }}
      style={{
        display: "inline-flex",
        "align-items": "center",
        "justify-content": "center",
        width: "16px",
        height: "16px",
        padding: "0",
        background: "transparent",
        border: "none",
        color: CHROME.text,
        cursor: props.disabled ? "default" : "pointer",
        opacity: props.disabled ? 0.3 : 1,
        "border-radius": "3px",
        "flex-shrink": "0",
      }}
    >
      <AiOutlineUndo size={12} />
    </button>
  );
}

function NumberRow(props: {
  name: string;
  value: number;
  defaultValue: number;
  onChange: (n: number) => void;
}) {
  const range = () => PARAM_RANGE[props.name];
  const isDefault = () => Object.is(props.value, props.defaultValue);
  const readoutStyle = {
    width: "72px",
    padding: "2px 6px",
    background: CHROME.surface,
    border: `1px solid ${CHROME.border}`,
    "border-radius": "4px",
    color: CHROME.text,
    "font-size": "11px",
    "font-family": "monospace",
    "text-align": "right",
  } as const;
  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        gap: "4px",
        "font-size": "12px",
      }}
    >
      <div
        style={{
          display: "flex",
          "flex-direction": "row",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "10px",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            "align-items": "center",
            gap: "6px",
            "font-family": "monospace",
            color: CHROME.textMuted,
            "min-width": "0",
          }}
        >
          <ResetButton
            disabled={isDefault()}
            onReset={() => props.onChange(props.defaultValue)}
          />
          {props.name}
        </span>
        <input
          type="text"
          value={String(props.value)}
          style={readoutStyle}
          onChange={(e) => {
            const n = Number(e.currentTarget.value);
            if (Number.isFinite(n)) props.onChange(n);
          }}
        />
      </div>
      <Show when={range()}>
        {(r) => (
          <input
            type="range"
            min={r().min}
            max={r().max}
            step={r().step}
            value={props.value}
            style={{ width: "100%", "accent-color": CHROME.accent }}
            onInput={(e) => {
              const n = Number(e.currentTarget.value);
              if (Number.isFinite(n)) props.onChange(n);
            }}
          />
        )}
      </Show>
    </div>
  );
}

function BoolRow(props: {
  name: string;
  value: boolean;
  defaultValue: boolean;
  onChange: (b: boolean) => void;
}) {
  const isDefault = () => props.value === props.defaultValue;
  return (
    <label
      style={{
        display: "flex",
        "flex-direction": "row",
        "align-items": "center",
        "justify-content": "space-between",
        gap: "10px",
        "font-size": "12px",
        cursor: "pointer",
      }}
    >
      <span
        style={{
          display: "inline-flex",
          "align-items": "center",
          gap: "6px",
          "font-family": "monospace",
          color: CHROME.textMuted,
          "min-width": "0",
        }}
      >
        <ResetButton
          disabled={isDefault()}
          onReset={() => props.onChange(props.defaultValue)}
        />
        {props.name}
      </span>
      <input
        type="checkbox"
        checked={props.value}
        onChange={(e) => props.onChange(e.currentTarget.checked)}
      />
    </label>
  );
}
