import { For, Show, createMemo } from "solid-js";
import { formatMmSs, handleKeyboard, xToMs } from "./seek-bar-gestures";

export type SeekBarEventKind = "auto-pause" | "marker" | "highlight" | "run";

export type SeekBarEvent = {
  timeMs: number;
  kind: SeekBarEventKind;
  label?: string;
};

export type SeekBarProps = {
  /** Current playhead position (ms). */
  valueMs: number;
  /** Full track length (ms). */
  maxMs: number;
  /** Optional event notches rendered on the track. */
  events?: readonly SeekBarEvent[];
  /** Optional buffered-end (ms). Rendered as a dim bar behind the played
   *  fill, like a streaming video player. */
  bufferedMs?: number;
  disabled?: boolean;
  /** Fires on each movement (keyboard + drag). */
  onInput?: (ms: number) => void;
  /** Fires on commit (keyup / pointerup). */
  onChange?: (ms: number) => void;
  /** Keyboard arrow step. Default 100ms. */
  smallStepMs?: number;
  /** Shift+arrow / PageUp / PageDown step. Default 5000ms. */
  largeStepMs?: number;
  ariaLabel?: string;
};

const TRACK_STROKE_W = 4;
/** CSS pixels. Barely larger than the 4px track so the playhead reads as
 *  a dot, not a puck. HTML element (not <circle>) so `preserveAspectRatio
 *  ="none"` doesn't stretch it horizontally. */
const PLAYHEAD_DIAMETER_PX = 8;
const NOTCH_HEIGHT = 10;

/**
 * Headless ARIA slider for replay seeking. SVG-rendered track + playhead +
 * event notches. Follows standard HTML range input semantics (arrows,
 * Home/End, pointer drag with capture). Palette-tracking via
 * `stroke-*` / `fill-*` Tailwind utilities.
 */
export function SeekBar(props: SeekBarProps) {
  const smallStep = () => props.smallStepMs ?? 100;
  const largeStep = () => props.largeStepMs ?? 5000;
  const value = () => clamp(props.valueMs, 0, Math.max(1, props.maxMs));
  const playedPct = () => (value() / Math.max(1, props.maxMs)) * 100;
  const bufferedPct = () =>
    ((props.bufferedMs ?? 0) / Math.max(1, props.maxMs)) * 100;

  let trackEl: SVGSVGElement | undefined;
  let scheduledInput: number | null = null;
  let pendingTarget: number | null = null;

  const flushPending = () => {
    scheduledInput = null;
    if (pendingTarget === null) return;
    const t = pendingTarget;
    pendingTarget = null;
    props.onInput?.(t);
  };

  const enqueueInput = (ms: number) => {
    pendingTarget = ms;
    if (scheduledInput !== null) return;
    scheduledInput = requestAnimationFrame(flushPending);
  };

  const trackRect = () => {
    if (!trackEl) return { left: 0, width: 0 };
    const r = trackEl.getBoundingClientRect();
    return { left: r.left, width: r.width };
  };

  const onPointerDown = (
    e: PointerEvent & { currentTarget: SVGSVGElement },
  ) => {
    if (props.disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const ms = xToMs(e.clientX, trackRect(), props.maxMs);
    enqueueInput(ms);
  };

  const onPointerMove = (
    e: PointerEvent & { currentTarget: SVGSVGElement },
  ) => {
    if (props.disabled) return;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const ms = xToMs(e.clientX, trackRect(), props.maxMs);
    enqueueInput(ms);
  };

  const onPointerUp = (e: PointerEvent & { currentTarget: SVGSVGElement }) => {
    if (props.disabled) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (scheduledInput !== null) {
      cancelAnimationFrame(scheduledInput);
      scheduledInput = null;
    }
    const ms = pendingTarget ?? xToMs(e.clientX, trackRect(), props.maxMs);
    pendingTarget = null;
    props.onInput?.(ms);
    props.onChange?.(ms);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (props.disabled) return;
    const next = handleKeyboard(e.key, e.shiftKey, {
      valueMs: value(),
      maxMs: props.maxMs,
      smallStepMs: smallStep(),
      largeStepMs: largeStep(),
    });
    if (next === null) return;
    e.preventDefault();
    props.onInput?.(next);
    props.onChange?.(next);
  };

  const notchClass = (kind: SeekBarEventKind): string => {
    switch (kind) {
      case "auto-pause":
        return "stroke-diagnostic-warning";
      case "marker":
        return "stroke-accent-primary";
      case "highlight":
        return "stroke-diagnostic-info";
      case "run":
        return "stroke-foreground-muted";
    }
  };

  const eventsOnTrack = createMemo(() =>
    (props.events ?? []).filter(
      (e) => e.timeMs >= 0 && e.timeMs <= props.maxMs,
    ),
  );

  return (
    <div
      class="relative flex min-w-0 flex-1 items-center"
      data-testid="seek-bar"
    >
      <svg
        ref={trackEl}
        role="slider"
        tabindex={props.disabled ? -1 : 0}
        aria-valuemin={0}
        aria-valuemax={props.maxMs}
        aria-valuenow={value()}
        aria-valuetext={formatMmSs(value())}
        aria-label={props.ariaLabel ?? "Seek"}
        aria-disabled={props.disabled || undefined}
        class="h-5 w-full cursor-pointer touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-1"
        classList={{
          "opacity-50 cursor-not-allowed": props.disabled,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        viewBox="0 0 100 20"
        preserveAspectRatio="none"
      >
        {/* Track */}
        <line
          x1={0}
          y1={10}
          x2={100}
          y2={10}
          stroke-width={TRACK_STROKE_W}
          stroke-linecap="round"
          class="stroke-background-offset"
          vector-effect="non-scaling-stroke"
        />
        {/* Buffered */}
        <Show when={bufferedPct() > 0}>
          <line
            x1={0}
            y1={10}
            x2={bufferedPct()}
            y2={10}
            stroke-width={TRACK_STROKE_W}
            stroke-linecap="round"
            class="stroke-foreground-subtle"
            opacity={0.3}
            vector-effect="non-scaling-stroke"
          />
        </Show>
        {/* Played */}
        <line
          x1={0}
          y1={10}
          x2={playedPct()}
          y2={10}
          stroke-width={TRACK_STROKE_W}
          stroke-linecap="round"
          class="stroke-accent-primary"
          vector-effect="non-scaling-stroke"
        />
        {/* Event notches */}
        <For each={eventsOnTrack()}>
          {(ev) => {
            const x = () => (ev.timeMs / Math.max(1, props.maxMs)) * 100;
            return (
              <line
                x1={x()}
                y1={10 - NOTCH_HEIGHT / 2}
                x2={x()}
                y2={10 + NOTCH_HEIGHT / 2}
                stroke-width={2}
                stroke-linecap="round"
                class={notchClass(ev.kind)}
                vector-effect="non-scaling-stroke"
              >
                <Show when={ev.label}>
                  <title>{ev.label}</title>
                </Show>
              </line>
            );
          }}
        </For>
      </svg>
      {/* Playhead - rendered as a DOM element so it stays a true circle
       *  regardless of the SVG's non-uniform aspect ratio. */}
      <div
        aria-hidden="true"
        class="pointer-events-none absolute top-1/2 rounded-full bg-accent-primary"
        style={{
          width: `${PLAYHEAD_DIAMETER_PX}px`,
          height: `${PLAYHEAD_DIAMETER_PX}px`,
          left: `${playedPct()}%`,
          transform: "translate(-50%, -50%)",
        }}
      />
    </div>
  );
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
