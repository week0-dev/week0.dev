import { For, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import type {
  Cable,
  Circuit,
  DeviceConfiguration,
  DeviceRegistry,
  HardwareElement,
  PinId,
  Uuid,
  WorldPosition,
} from "../types.js";
import { Generic } from "./Generic.jsx";
import { CHROME, cableStyle } from "./palette.js";

export interface ElementContextMenuEvent {
  id: Uuid;
  screen: { x: number; y: number };
}

export interface CircuitPreviewProps {
  circuit: Circuit;
  registry: DeviceRegistry;
  /**
   * Current camera (viewBox in world units). Controlled — the parent
   * owns the signal and feeds updates in via `onCameraChange`. Keeping
   * camera state outside the preview makes it a first-class piece of
   * recordable state: pause → drag → resume reassigns the recorded
   * camera, and the view snaps back to where it was.
   *
   * Use `computeContentBounds(circuit, registry, padding)` for an
   * initial value or to drive a "snap to fit" button.
   */
  camera: Camera;
  /**
   * Fires whenever the user pans or zooms. Must round-trip into
   * `camera` or the view won't move. Omit to render a locked view
   * (useful for playback or screenshots).
   */
  onCameraChange?: (camera: Camera) => void;
  /**
   * Fires when the user clicks the empty canvas background (not an
   * element, not a cable). The `WorldPosition` is in the same coord
   * space as `HardwareElement.position`. When provided, an invisible
   * full-viewBox `<rect>` behind the content catches the click so a
   * device body underneath does not swallow it.
   */
  onBackgroundClick?: (world: WorldPosition) => void;
  /** Optional CSS cursor for the canvas background (e.g. "crosshair"). */
  backgroundCursor?: string;
  /**
   * When provided, element bodies become draggable. Fires once per
   * drag, on pointerup, with the final world position. Drag preview
   * lives in a local signal and never enters the parent store, so
   * pointermove events don't thrash reactivity. World position is
   * snapped to a 10-unit grid.
   */
  onElementDragCommit?: (id: Uuid, to: WorldPosition) => void;
  /** Right-click on a device body. Screen coords in client space. */
  onElementContextMenu?: (event: ElementContextMenuEvent) => void;
  /** Fires when the user edits an inline config field on an element. */
  onElementConfigChange?: (id: Uuid, fieldId: string, value: string) => void;
  /** Reports which cable the pointer is currently hovering, if any. */
  onHoverCableChange?: (cableId: Uuid | undefined) => void;
  /** Right-click on a cable. Screen coords in client space. */
  onCableContextMenu?: (event: {
    id: Uuid;
    screen: { x: number; y: number };
  }) => void;
  /**
   * Right-click on empty canvas (not an element, not a cable). Used
   * by the editor to show global actions like "delete all". The
   * default browser context menu is suppressed when this is set.
   */
  onBackgroundContextMenu?: (event: {
    screen: { x: number; y: number };
  }) => void;
  /**
   * Pin currently armed as the start of a wire draft. Renders with a
   * ring + oversized radius. When set, the owning element also shows a
   * subtle highlight.
   */
  focusedPin?: PinId;
  /**
   * Click on a pin. Caller is responsible for the draft state machine
   * (first click arms, second click completes). Omit to make pins
   * non-interactive.
   */
  onPinClick?: (pin: PinId) => void;
}

export interface Camera {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MIN_VIEWBOX = 100;
const MAX_VIEWBOX = 20000;
const ZOOM_STEP = 1.15;
const PAN_THRESHOLD_PX = 3;
const GRID_MINOR = 20;
const GRID_MAJOR = 100;

const DRAG_GRID = 10;

function snap(n: number): number {
  return Math.round(n / DRAG_GRID) * DRAG_GRID;
}

/**
 * View-only SVG render of a Circuit. The camera is controlled — the
 * parent owns the `{x, y, w, h}` viewBox and receives pan/zoom edits
 * via `onCameraChange`. That makes camera state recordable alongside
 * the circuit: on playback, reassigning `camera` snaps the view back.
 */
export function CircuitPreview(props: CircuitPreviewProps) {
  let svgRef: SVGSVGElement | undefined;

  const viewBoxAttr = () => {
    const c = props.camera;
    return `${c.x} ${c.y} ${c.w} ${c.h}`;
  };

  // Pan + click-vs-drag disambiguation on the background. If the pointer
  // moves more than the threshold between down and up, treat the gesture
  // as a pan; otherwise fall through to `onBackgroundClick`.
  let panState: {
    clientX: number;
    clientY: number;
    camX: number;
    camY: number;
    moved: boolean;
  } | null = null;

  const screenToWorld = (clientX: number, clientY: number) => {
    if (!svgRef) return null;
    const pt = svgRef.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svgRef.getScreenCTM();
    if (!ctm) return null;
    const w = pt.matrixTransform(ctm.inverse());
    return { x: w.x, y: w.y };
  };

  const onBackgroundPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const c = props.camera;
    panState = {
      clientX: e.clientX,
      clientY: e.clientY,
      camX: c.x,
      camY: c.y,
      moved: false,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onBackgroundPointerMove = (e: PointerEvent) => {
    if (!panState || !svgRef) return;
    const dx = e.clientX - panState.clientX;
    const dy = e.clientY - panState.clientY;
    if (!panState.moved && Math.hypot(dx, dy) < PAN_THRESHOLD_PX) return;
    panState.moved = true;
    // Use the SVG's current transform, not `viewBox / boundingRect`.
    // The default `preserveAspectRatio="xMidYMid meet"` letterboxes the
    // viewBox when the content aspect doesn't match the SVG's rendered
    // aspect — then `viewBox.w / rect.width` is wrong on one axis and
    // pan drifts (the pointer and the canvas don't move together).
    // `getScreenCTM()` already folds in both viewBox and aspect fit, so
    // `1 / ctm.a` is the correct world-per-screen-pixel scale on each
    // axis. `.a` and `.d` are constant across a pure pan — no feedback
    // loop against the camera updates we're emitting.
    const ctm = svgRef.getScreenCTM();
    if (!ctm) return;
    const worldPerPxX = 1 / ctm.a;
    const worldPerPxY = 1 / ctm.d;
    const c = props.camera;
    props.onCameraChange?.({
      ...c,
      x: panState.camX - dx * worldPerPxX,
      y: panState.camY - dy * worldPerPxY,
    });
  };

  const onBackgroundPointerUp = (e: PointerEvent) => {
    const start = panState;
    panState = null;
    try {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    if (!start || start.moved) return;
    const cb = props.onBackgroundClick;
    if (!cb) return;
    const world = screenToWorld(e.clientX, e.clientY);
    if (world) cb(world);
  };

  const onWheel = (e: WheelEvent) => {
    if (!svgRef) return;
    e.preventDefault();
    // Get the cursor's true world position via the CTM (accounts for
    // viewBox aspect-fit letterboxing). Then keep that world point
    // stationary under the cursor as we rescale the viewBox.
    const world = screenToWorld(e.clientX, e.clientY);
    if (!world) return;
    const c = props.camera;
    const fracX = (world.x - c.x) / c.w;
    const fracY = (world.y - c.y) / c.h;
    const factor = e.deltaY < 0 ? 1 / ZOOM_STEP : ZOOM_STEP;
    const newW = clamp(c.w * factor, MIN_VIEWBOX, MAX_VIEWBOX);
    const newH = clamp(c.h * factor, MIN_VIEWBOX, MAX_VIEWBOX);
    props.onCameraChange?.({
      x: world.x - fracX * newW,
      y: world.y - fracY * newH,
      w: newW,
      h: newH,
    });
  };

  onMount(() => {
    if (!svgRef) return;
    // Register wheel non-passively so preventDefault stops page scroll.
    svgRef.addEventListener("wheel", onWheel, { passive: false });
  });
  onCleanup(() => {
    if (!svgRef) return;
    svgRef.removeEventListener("wheel", onWheel);
  });

  const [hoveredCable, setHoveredCable] = createSignal<Uuid | undefined>();
  const hoveredPinsByElement = createMemo<Map<Uuid, Set<string>>>(() => {
    const result = new Map<Uuid, Set<string>>();
    const id = hoveredCable();
    if (!id) return result;
    const cable = props.circuit.cables[id];
    if (!cable) return result;
    const push = (element: Uuid, pin: string) => {
      let set = result.get(element);
      if (!set) {
        set = new Set();
        result.set(element, set);
      }
      set.add(pin);
    };
    push(cable.left.element, cable.left.pin);
    push(cable.right.element, cable.right.pin);
    return result;
  });

  // The background rect doubles as (a) grid fill and (b) the pointer
  // target for pan / click / menu-close. Make it absurdly large in world
  // coords so it always covers whatever the camera is looking at.
  const BG_EXTENT = 100000;
  const backgroundCursor = () => {
    if (panState) return "grabbing";
    return props.backgroundCursor ?? "grab";
  };

  return (
    <svg
      ref={svgRef}
      viewBox={viewBoxAttr()}
      xmlns="http://www.w3.org/2000/svg"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <defs>
        <pattern
          id="hw-grid-minor"
          width={GRID_MINOR}
          height={GRID_MINOR}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M ${GRID_MINOR} 0 L 0 0 0 ${GRID_MINOR}`}
            fill="none"
            stroke={CHROME.surfaceOffset}
            stroke-width="0.5"
          />
        </pattern>
        <pattern
          id="hw-grid-major"
          width={GRID_MAJOR}
          height={GRID_MAJOR}
          patternUnits="userSpaceOnUse"
        >
          <rect
            width={GRID_MAJOR}
            height={GRID_MAJOR}
            fill="url(#hw-grid-minor)"
          />
          <path
            d={`M ${GRID_MAJOR} 0 L 0 0 0 ${GRID_MAJOR}`}
            fill="none"
            stroke={CHROME.border}
            stroke-width="1"
          />
        </pattern>
      </defs>
      <rect
        x={-BG_EXTENT / 2}
        y={-BG_EXTENT / 2}
        width={BG_EXTENT}
        height={BG_EXTENT}
        fill="url(#hw-grid-major)"
        style={{ cursor: backgroundCursor() }}
        onPointerDown={onBackgroundPointerDown}
        onPointerMove={onBackgroundPointerMove}
        onPointerUp={onBackgroundPointerUp}
        onPointerCancel={onBackgroundPointerUp}
        onContextMenu={
          props.onBackgroundContextMenu
            ? (e) => {
                e.preventDefault();
                e.stopPropagation();
                props.onBackgroundContextMenu!({
                  screen: { x: e.clientX, y: e.clientY },
                });
              }
            : undefined
        }
        data-role="background"
      />
      <For each={Object.entries(props.circuit.cables)}>
        {([id, cable]) => {
          const style = cableStyle(cable, props.circuit, props.registry);
          return (
            <CableGlyph
              cableId={id}
              cable={cable}
              color={style.color}
              dashArray={style.dashArray}
              hovered={hoveredCable() === id}
              onHover={(hovered) => {
                if (hovered) {
                  setHoveredCable(id);
                  props.onHoverCableChange?.(id);
                } else {
                  // Read first, then clear — avoid the "clear-then-check"
                  // race that leaves the parent still thinking we're hovered.
                  const wasActive = hoveredCable() === id;
                  if (wasActive) {
                    setHoveredCable(undefined);
                    props.onHoverCableChange?.(undefined);
                  }
                }
              }}
              onContextMenu={
                props.onCableContextMenu
                  ? ({ screen }) => props.onCableContextMenu!({ id, screen })
                  : undefined
              }
            />
          );
        }}
      </For>
      <For each={Object.entries(props.circuit.elements)}>
        {([id, el]) => {
          const def = props.registry[el.kind];
          if (!def) return null;
          return (
            <DraggableElement
              id={id}
              element={el}
              configuration={def}
              svgRef={() => svgRef}
              onDragCommit={props.onElementDragCommit}
              onContextMenu={props.onElementContextMenu}
              hoveredPins={hoveredPinsByElement().get(id)}
              focusedPin={
                props.focusedPin?.element === id
                  ? props.focusedPin.pin
                  : undefined
              }
              onPinClick={
                props.onPinClick
                  ? (pin) => props.onPinClick!({ element: id, pin })
                  : undefined
              }
              onConfigChange={
                props.onElementConfigChange
                  ? (fieldId, value) =>
                      props.onElementConfigChange!(id, fieldId, value)
                  : undefined
              }
              annotations={deviceAnnotations(props.circuit, props.registry, id)}
            />
          );
        }}
      </For>
    </svg>
  );
}

interface DraggableElementProps {
  id: Uuid;
  element: HardwareElement;
  configuration: DeviceConfiguration;
  svgRef: () => SVGSVGElement | undefined;
  onDragCommit?: (id: Uuid, to: WorldPosition) => void;
  onContextMenu?: (event: ElementContextMenuEvent) => void;
  hoveredPins?: ReadonlySet<string>;
  focusedPin?: string;
  onPinClick?: (pinId: string) => void;
  onConfigChange?: (fieldId: string, value: string) => void;
  annotations?: readonly string[];
}

function DraggableElement(props: DraggableElementProps) {
  const [dragPos, setDragPos] = createSignal<WorldPosition | null>(null);
  let startPointer: WorldPosition | null = null;
  let startElement: WorldPosition | null = null;

  const boundPins = () => {
    const set = new Set<string>();
    for (const [pin, cables] of Object.entries(props.element.connections)) {
      if (cables.length > 0) set.add(pin);
    }
    return set;
  };

  const toWorld = (clientX: number, clientY: number): WorldPosition | null => {
    const svg = props.svgRef();
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const w = pt.matrixTransform(ctm.inverse());
    return { x: w.x, y: w.y };
  };

  const onPointerDown = (e: PointerEvent) => {
    if (!props.onDragCommit) return;
    if (e.button !== 0) return;
    const world = toWorld(e.clientX, e.clientY);
    if (!world) return;
    startPointer = world;
    startElement = { x: props.element.position.x, y: props.element.position.y };
    setDragPos(startElement);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    e.stopPropagation();
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!startPointer || !startElement) return;
    const world = toWorld(e.clientX, e.clientY);
    if (!world) return;
    const dx = world.x - startPointer.x;
    const dy = world.y - startPointer.y;
    setDragPos({
      x: snap(startElement.x + dx),
      y: snap(startElement.y + dy),
    });
  };

  const commit = (e: PointerEvent) => {
    const final = dragPos();
    const started = startElement;
    startPointer = null;
    startElement = null;
    setDragPos(null);
    try {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    } catch {
      // Already released (e.g. pointercancel path) — fine.
    }
    if (!final || !started) return;
    if (final.x === started.x && final.y === started.y) return;
    props.onDragCommit?.(props.id, final);
  };

  const position = () => dragPos() ?? props.element.position;
  const draggable = () => props.onDragCommit !== undefined;

  const handleContext = (e: MouseEvent) => {
    if (!props.onContextMenu) return;
    e.preventDefault();
    e.stopPropagation();
    props.onContextMenu({
      id: props.id,
      screen: { x: e.clientX, y: e.clientY },
    });
  };

  return (
    <g
      transform={`translate(${position().x} ${position().y})`}
      data-element-id={props.id}
      style={{
        cursor: draggable() ? (dragPos() ? "grabbing" : "grab") : "default",
      }}
      onPointerDown={draggable() ? onPointerDown : undefined}
      onPointerMove={draggable() ? onPointerMove : undefined}
      onPointerUp={draggable() ? commit : undefined}
      onPointerCancel={draggable() ? commit : undefined}
      onContextMenu={props.onContextMenu ? handleContext : undefined}
    >
      <Generic
        configuration={props.configuration}
        flipH={props.element.flipH}
        flipV={props.element.flipV}
        hoveredPins={props.hoveredPins}
        boundPins={boundPins()}
        focusedPin={props.focusedPin}
        onPinClick={props.onPinClick}
        configValues={props.element.config}
        onConfigChange={props.onConfigChange}
        annotations={props.annotations}
      />
    </g>
  );
}

function CableGlyph(props: {
  cableId: string;
  cable: Cable;
  color: string;
  dashArray?: string;
  hovered: boolean;
  onHover: (hovered: boolean) => void;
  onContextMenu?: (event: { screen: { x: number; y: number } }) => void;
}) {
  const d = () =>
    props.cable.waypoints
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
      .join(" ");
  return (
    <g data-cable-id={props.cableId}>
      {/* Wide transparent hit path so the hover target doesn't require
          pixel-perfect aim on the thin visible stroke. */}
      <path
        d={d()}
        fill="none"
        stroke="transparent"
        stroke-width={14}
        stroke-linecap="round"
        stroke-linejoin="round"
        pointer-events="stroke"
        onPointerEnter={() => props.onHover(true)}
        onPointerLeave={() => props.onHover(false)}
        onContextMenu={
          props.onContextMenu
            ? (e) => {
                e.preventDefault();
                e.stopPropagation();
                props.onContextMenu!({
                  screen: { x: e.clientX, y: e.clientY },
                });
              }
            : undefined
        }
      />
      <path
        d={d()}
        fill="none"
        stroke={props.color}
        stroke-width={props.hovered ? 5 : 3}
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-dasharray={props.dashArray}
        pointer-events="none"
      />
    </g>
  );
}

/**
 * Camera that fits every device + waypoint with `padding` world units
 * of breathing room. Returns a sane default when the circuit is empty.
 * Pure — call it to seed an initial camera or to drive a focus button.
 */
export function computeContentBounds(
  circuit: Circuit,
  registry: DeviceRegistry,
  padding = 50,
): Camera {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of Object.values(circuit.elements)) {
    const def = registry[el.kind];
    if (!def) continue;
    const hw = def.size.width / 2;
    const hh = def.size.height / 2;
    minX = Math.min(minX, el.position.x - hw);
    minY = Math.min(minY, el.position.y - hh);
    maxX = Math.max(maxX, el.position.x + hw);
    maxY = Math.max(maxY, el.position.y + hh);
  }
  for (const cable of Object.values(circuit.cables)) {
    for (const p of cable.waypoints) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }

  if (!Number.isFinite(minX)) {
    return { x: -400, y: -300, w: 800, h: 600 };
  }
  return {
    x: minX - padding,
    y: minY - padding,
    w: maxX - minX + padding * 2,
    h: maxY - minY + padding * 2,
  };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/**
 * Lines to render inside a device body under its display name. Keyed
 * by device kind — currently only `pwm-motor-controller` surfaces
 * anything (its PWM source). Easy to extend when other devices want
 * similar provenance hints.
 */
function deviceAnnotations(
  circuit: Circuit,
  registry: DeviceRegistry,
  elementId: Uuid,
): string[] {
  const el = circuit.elements[elementId];
  if (!el) return [];
  if (el.kind === "pwm-motor-controller") {
    const line = describePwmSource(circuit, registry, elementId);
    return line ? [line] : [];
  }
  return [];
}

function describePwmSource(
  circuit: Circuit,
  registry: DeviceRegistry,
  mcId: Uuid,
): string | undefined {
  const mc = circuit.elements[mcId];
  if (!mc) return undefined;
  const pwmCables = mc.connections["pwm"] ?? [];
  const cableId = pwmCables[0];
  if (!cableId) return undefined;
  const cable = circuit.cables[cableId];
  if (!cable) return undefined;
  const far = cable.left.element === mcId ? cable.right : cable.left;
  const farEl = circuit.elements[far.element];
  const farDef = farEl ? registry[farEl.kind] : undefined;
  if (!farEl || !farDef) return undefined;
  const pinDef = farDef.pins.find((p) => p.id === far.pin);
  const pinLabel = pinDef?.label ?? far.pin;
  return `Controlled by: ${farDef.displayName} ${pinLabel}`;
}
