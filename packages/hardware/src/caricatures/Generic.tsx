import { For, Show, createSignal } from "solid-js";
import type {
  ConfigFieldSpec,
  DeviceConfiguration,
  PinConfiguration,
  PinSide,
} from "../types.js";
import { effectivePinLocal, effectivePinSide } from "../circuit.js";
import {
  CHROME,
  DEVICE_BODY_FILL,
  DEVICE_BODY_STROKE,
  DEVICE_LABEL_FILL,
  PIN_KIND_COLOUR,
  PIN_LABEL_FILL,
  PIN_STROKE,
} from "./palette.js";

export interface GenericProps {
  configuration: DeviceConfiguration;
  flipH?: boolean;
  flipV?: boolean;
  /**
   * Pin ids on this device that should render in a "hovered" state
   * (bolder outline + thicker stroke). Supplied by the parent when a
   * cable connected to one of these pins is being hovered.
   */
  hoveredPins?: ReadonlySet<string>;
  /**
   * Pin ids that already have a cable attached. Rendered without a
   * pointer cursor and with `onPinClick` suppressed — the editor's
   * one-cable-per-pin rule is enforced visually here.
   */
  boundPins?: ReadonlySet<string>;
  /**
   * Pin id currently armed as the start of a wire draft. Renders big
   * with a ring so the user can see what they're drawing from.
   */
  focusedPin?: string;
  /**
   * Current values of the element's config fields (keyed by
   * `ConfigFieldSpec.id`). Rendered as inline inputs inside the body
   * when `configuration.configFields` is non-empty.
   */
  configValues?: Record<string, string>;
  /** Fires when the user edits an inline config field. */
  onConfigChange?: (fieldId: string, value: string) => void;
  /**
   * When provided, pins become clickable targets. First click starts a
   * wire draft, second click on another pin closes it — but all of
   * that lives in the caller; this callback just reports the pin id.
   */
  onPinClick?: (pinId: string) => void;
  /**
   * Small informational lines rendered inside the body under the
   * display name. Caller computes them (e.g. "Controlled by:
   * SystemCore · Smart IO 3" from the circuit's wiring). No layout —
   * lines stack top-down from `y = labelFontSize/2 + 10`.
   */
  annotations?: readonly string[];
}

const PIN_RADIUS = 5;
const PIN_RADIUS_HOVERED = 7;
const PIN_RADIUS_BIG = 12;
const PIN_LABEL_OFFSET = 10;
const LABEL_FONT_SIZE = 16;
const PIN_LABEL_FONT_SIZE = 13;
const ANNOTATION_FONT_SIZE = 10;

export function Generic(props: GenericProps) {
  const halfWidth = () => props.configuration.size.width / 2;
  const halfHeight = () => props.configuration.size.height / 2;
  return (
    <g data-kind={props.configuration.kind}>
      <rect
        x={-halfWidth()}
        y={-halfHeight()}
        width={props.configuration.size.width}
        height={props.configuration.size.height}
        rx={8}
        fill={DEVICE_BODY_FILL}
        stroke={DEVICE_BODY_STROKE}
        stroke-width={2}
      />
      <text
        x={0}
        y={0}
        text-anchor="middle"
        dominant-baseline="middle"
        fill={DEVICE_LABEL_FILL}
        font-size={`${LABEL_FONT_SIZE}`}
        font-family="sans-serif"
      >
        {props.configuration.displayName}
      </text>
      <For each={props.annotations ?? []}>
        {(line, i) => (
          <text
            x={0}
            y={LABEL_FONT_SIZE / 2 + 10 + i() * (ANNOTATION_FONT_SIZE + 2)}
            text-anchor="middle"
            dominant-baseline="middle"
            fill={PIN_LABEL_FILL}
            font-size={`${ANNOTATION_FONT_SIZE}`}
            font-family="sans-serif"
            pointer-events="none"
          >
            {line}
          </text>
        )}
      </For>
      <For each={props.configuration.pins}>
        {(pin) => (
          <PinGlyph
            pin={pin}
            flipH={props.flipH}
            flipV={props.flipV}
            hovered={props.hoveredPins?.has(pin.id) ?? false}
            focused={props.focusedPin === pin.id}
            bound={props.boundPins?.has(pin.id) ?? false}
            onClick={props.onPinClick}
          />
        )}
      </For>
      <Show when={(props.configuration.configFields?.length ?? 0) > 0}>
        <ConfigFieldPanel
          fields={props.configuration.configFields!}
          values={props.configValues ?? {}}
          onChange={props.onConfigChange}
        />
      </Show>
    </g>
  );
}

const CONFIG_PANEL_WIDTH = 170;
const CONFIG_ROW_HEIGHT = 34;
const CONFIG_FONT_SIZE = 15;

function ConfigFieldPanel(props: {
  fields: ConfigFieldSpec[];
  values: Record<string, string>;
  onChange?: (fieldId: string, value: string) => void;
}) {
  const panelHeight = () => props.fields.length * CONFIG_ROW_HEIGHT + 16;
  return (
    <foreignObject
      x={-CONFIG_PANEL_WIDTH / 2}
      y={LABEL_FONT_SIZE + 4}
      width={CONFIG_PANEL_WIDTH}
      height={panelHeight()}
    >
      <div
        style={{
          display: "flex",
          "flex-direction": "column",
          gap: "6px",
          padding: "6px",
          "font-family": "sans-serif",
          "font-size": `${CONFIG_FONT_SIZE}px`,
          color: CHROME.text,
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
      >
        <For each={props.fields}>
          {(field) => (
            <label
              style={{
                display: "flex",
                "align-items": "center",
                gap: "6px",
              }}
            >
              <span style={{ opacity: "0.75" }}>{field.label}</span>
              <input
                type={field.kind === "number" ? "number" : "text"}
                value={props.values[field.id] ?? ""}
                placeholder={field.placeholder}
                min={field.min}
                max={field.max}
                onInput={(e) =>
                  props.onChange?.(field.id, e.currentTarget.value)
                }
                style={{
                  flex: "1",
                  "min-width": "0",
                  padding: "4px 6px",
                  background: CHROME.surface,
                  border: `1px solid ${CHROME.border}`,
                  "border-radius": "4px",
                  color: CHROME.text,
                  "font-size": `${CONFIG_FONT_SIZE}px`,
                  "font-family": "sans-serif",
                }}
              />
            </label>
          )}
        </For>
      </div>
    </foreignObject>
  );
}

function PinGlyph(props: {
  pin: PinConfiguration;
  flipH?: boolean;
  flipV?: boolean;
  hovered: boolean;
  focused?: boolean;
  bound?: boolean;
  onClick?: (pinId: string) => void;
}) {
  const [pointerOver, setPointerOver] = createSignal(false);
  const colour = () => props.pin.color ?? PIN_KIND_COLOUR[props.pin.kind];
  const localPos = () =>
    effectivePinLocal(
      props.pin.position,
      props.pin.side,
      props.flipH,
      props.flipV,
    );
  const side = () => effectivePinSide(props.pin.side, props.flipH, props.flipV);
  const label = () => labelPlacement(localPos(), side());
  const clickable = () => !!props.onClick && !props.bound;
  const big = () => (pointerOver() && clickable()) || props.focused;
  const radius = () =>
    big() ? PIN_RADIUS_BIG : props.hovered ? PIN_RADIUS_HOVERED : PIN_RADIUS;
  const stroke = () => (big() ? 2.5 : props.hovered ? 2 : 1);
  return (
    <g data-pin={props.pin.id}>
      <circle
        cx={localPos().x}
        cy={localPos().y}
        r={radius()}
        fill={colour()}
        stroke={PIN_STROKE}
        stroke-width={stroke()}
        style={{ cursor: clickable() ? "pointer" : undefined }}
        onPointerEnter={() => setPointerOver(true)}
        onPointerLeave={() => setPointerOver(false)}
        onPointerDown={
          clickable()
            ? (e) => {
                // Don't let the element's drag handler grab this
                // pointerdown — a pin click must stay a click.
                e.stopPropagation();
              }
            : undefined
        }
        onClick={
          clickable()
            ? (e) => {
                e.stopPropagation();
                props.onClick!(props.pin.id);
              }
            : undefined
        }
      />
      <Show when={props.focused}>
        <circle
          cx={localPos().x}
          cy={localPos().y}
          r={radius() + 4}
          fill="none"
          stroke={colour()}
          stroke-width={1.5}
          stroke-dasharray="3 3"
          pointer-events="none"
        />
      </Show>
      <Show when={props.pin.label}>
        {(label_) => {
          const bubble = () => {
            const text = label_();
            const textWidth = text.length * PIN_LABEL_FONT_SIZE * 0.6;
            const textHeight = PIN_LABEL_FONT_SIZE;
            const padX = 4;
            const padY = 2;
            const w = textWidth + padX * 2;
            const h = textHeight + padY * 2;
            const lp = label();
            let x: number;
            switch (lp.anchor) {
              case "start":
                x = lp.x - padX;
                break;
              case "end":
                x = lp.x - textWidth - padX;
                break;
              case "middle":
                x = lp.x - w / 2;
                break;
            }
            let y: number;
            switch (lp.baseline) {
              case "middle":
                y = lp.y - h / 2;
                break;
              case "hanging":
                y = lp.y - padY;
                break;
              case "auto":
                y = lp.y - textHeight - padY;
                break;
            }
            return { x, y, w, h, textY: y + h / 2 };
          };
          return (
            <>
              <rect
                x={bubble().x}
                y={bubble().y}
                width={bubble().w}
                height={bubble().h}
                rx={bubble().h / 2}
                fill={DEVICE_BODY_FILL}
                stroke={DEVICE_BODY_STROKE}
                stroke-width={0.5}
                pointer-events="none"
              />
              <text
                x={label().x}
                y={bubble().textY}
                text-anchor={label().anchor}
                dominant-baseline="central"
                fill={PIN_LABEL_FILL}
                font-size={`${PIN_LABEL_FONT_SIZE}`}
                font-family="sans-serif"
                pointer-events="none"
              >
                {label_()}
              </text>
            </>
          );
        }}
      </Show>
      <title>{`${props.pin.id} (${props.pin.kind})`}</title>
    </g>
  );
}

interface LabelPlacement {
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  baseline: "middle" | "hanging" | "auto";
}

function labelPlacement(
  pos: { x: number; y: number },
  side: PinSide | undefined,
): LabelPlacement {
  const s = side ?? "right";
  switch (s) {
    case "left":
      return {
        x: pos.x - PIN_LABEL_OFFSET,
        y: pos.y,
        anchor: "end",
        baseline: "middle",
      };
    case "right":
      return {
        x: pos.x + PIN_LABEL_OFFSET,
        y: pos.y,
        anchor: "start",
        baseline: "middle",
      };
    case "top":
      return {
        x: pos.x,
        y: pos.y - PIN_LABEL_OFFSET,
        anchor: "middle",
        baseline: "auto",
      };
    case "bottom":
      return {
        x: pos.x,
        y: pos.y + PIN_LABEL_OFFSET,
        anchor: "middle",
        baseline: "hanging",
      };
  }
}
