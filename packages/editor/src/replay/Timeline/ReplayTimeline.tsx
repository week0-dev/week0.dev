import {
  createEffect,
  createSignal,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import type { ReplayEvent } from "@learnrobotics/events";
import type { ReplayController } from "../useReplayHost";
import { BAR_HEIGHT, drawTimeline, type TimelineColors } from "./drawTimeline";
import { useWaveform } from "./useWaveform";

const MIN_ZOOM = 1;
const MAX_ZOOM = 200;
const ZOOM_FACTOR_PER_NOTCH = 1.15;
const DEFAULT_HEIGHT = BAR_HEIGHT + 12;

export type ReplayTimelineProps = {
  /** Reactive controller accessor. Null while the replay pane is still
   * mounting; the component hides the waveform band and drag handlers
   * no-op until it resolves. */
  controller: () => ReplayController | null;
  /** Audio source for the waveform. Same url the replay pane plays. */
  audioUrl: string;
  /** All events in the recording. */
  events: readonly ReplayEvent[];
  /** Optional caller hook — fires after the controller has been seeked.
   * Useful if the author UI wants to track scrub position for logging. */
  onScrub?: (ms: number) => void;
};

function resolveColors(el: HTMLElement): TimelineColors {
  const read = (name: string): string => {
    const raw = getComputedStyle(el).getPropertyValue(name).trim();
    return raw || "#888";
  };
  // Palette variables are RGB triples (see web/src/styles.css). Wrap them
  // in `rgb(...)` for canvas consumption; fall back to whatever was in
  // the var if it already parses as a color.
  const toRgb = (name: string, alpha = 1): string => {
    const raw = read(name);
    if (raw.startsWith("#") || raw.startsWith("rgb")) {
      return raw;
    }
    if (alpha === 1) return `rgb(${raw})`;
    return `rgba(${raw}, ${alpha})`;
  };
  return {
    outline: toRgb("--palette-background-offset"),
    waveform: toRgb("--palette-foreground-subtle"),
    tickMinor: toRgb("--palette-foreground-subtle"),
    tickMajor: toRgb("--palette-foreground-muted"),
    tickLabel: toRgb("--palette-foreground-muted"),
    highlightEditor: toRgb("--palette-accent-primary"),
    highlightMdx: toRgb("--palette-diagnostic-info"),
    highlightOther: toRgb("--palette-foreground-muted"),
    autoPauseButton: toRgb("--palette-accent-danger"),
    autoPauseEdit: toRgb("--palette-diagnostic-warning"),
    marker: toRgb("--palette-accent-primary"),
    playhead: toRgb("--palette-primary"),
  };
}

export function ReplayTimeline(props: ReplayTimelineProps) {
  let container: HTMLDivElement | undefined;
  let canvas: HTMLCanvasElement | undefined;
  let ctx2d: CanvasRenderingContext2D | undefined;

  const [cssWidth, setCssWidth] = createSignal(0);
  const [cssHeight, setCssHeight] = createSignal(DEFAULT_HEIGHT);
  const [zoom, setZoom] = createSignal(1);
  const [offsetMs, setOffsetMs] = createSignal(0);

  const peaks = useWaveform(
    () => props.audioUrl,
    () => Math.max(100, Math.floor(cssWidth())),
  );

  const durationMs = () =>
    Math.max(props.controller()?.durationMs() ?? 0, 1);
  const spanMs = () => durationMs() / zoom();

  const clampOffset = (ms: number, span: number): number =>
    Math.max(0, Math.min(ms, durationMs() - span));

  const resizeCanvas = () => {
    if (!canvas || !container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx2d?.setTransform(dpr, 0, 0, dpr, 0, 0);
    setCssWidth(w);
    setCssHeight(h);
  };

  const redraw = () => {
    if (!canvas || !ctx2d) return;
    const controller = props.controller();
    drawTimeline(canvas, ctx2d, {
      startMs: offsetMs(),
      spanMs: spanMs(),
      durationMs: durationMs(),
      currentMs: controller?.currentMs() ?? 0,
      peaks: peaks(),
      events: props.events,
      colors: resolveColors(canvas),
    });
  };

  createEffect(() => {
    // Subscribe
    props.controller()?.currentMs();
    props.controller()?.durationMs();
    peaks();
    zoom();
    offsetMs();
    cssWidth();
    cssHeight();
    // `props.events` is a value prop; Solid tracks via proxy reads.
    void props.events.length;
    redraw();
  });

  function xToMs(clientX: number): number {
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    const padding = Math.max(4, (rect.height - BAR_HEIGHT) / 2);
    const barWidth = rect.width - padding * 2;
    if (barWidth <= 0) return 0;
    const relX = clientX - rect.left - padding;
    const fraction = Math.max(0, Math.min(1, relX / barWidth));
    return offsetMs() + fraction * spanMs();
  }

  function cursorFraction(clientX: number): number {
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    const padding = Math.max(4, (rect.height - BAR_HEIGHT) / 2);
    const barWidth = rect.width - padding * 2;
    if (barWidth <= 0) return 0;
    const relX = clientX - rect.left - padding;
    return Math.max(0, Math.min(1, relX / barWidth));
  }

  function seekTo(ms: number) {
    const clamped = Math.max(0, Math.min(durationMs(), ms));
    props.controller()?.seek(clamped);
    props.onScrub?.(clamped);
  }

  function handlePointerDown(e: PointerEvent) {
    (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
    seekTo(xToMs(e.clientX));
  }

  function handlePointerMove(e: PointerEvent) {
    if (e.buttons === 0) return;
    seekTo(xToMs(e.clientX));
  }

  function handleWheel(e: WheelEvent) {
    e.preventDefault();
    const pan = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (pan) {
      const dominant =
        Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const deltaMs = (dominant / 500) * spanMs();
      setOffsetMs((prev) => clampOffset(prev + deltaMs, spanMs()));
    } else {
      const notches = e.deltaY / 100;
      const factor = Math.pow(ZOOM_FACTOR_PER_NOTCH, -notches);
      const oldZoom = zoom();
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, oldZoom * factor));
      if (newZoom === oldZoom) return;
      const oldSpan = durationMs() / oldZoom;
      const newSpan = durationMs() / newZoom;
      const frac = cursorFraction(e.clientX);
      const anchor = offsetMs() + frac * oldSpan;
      setZoom(newZoom);
      setOffsetMs(clampOffset(anchor - frac * newSpan, newSpan));
    }
  }

  onMount(() => {
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx2d = ctx;
    resizeCanvas();
    redraw();

    const observer = new ResizeObserver(() => {
      resizeCanvas();
      redraw();
    });
    observer.observe(container);
    onCleanup(() => observer.disconnect());
  });

  return (
    <div
      ref={container}
      class="relative h-[68px] w-full select-none"
      style={{ height: `${DEFAULT_HEIGHT}px` }}
    >
      <canvas
        ref={canvas}
        class="block h-full w-full"
        style={{ cursor: "pointer", "touch-action": "none" }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onWheel={handleWheel}
      />
      <Show when={!props.controller()}>
        <div
          class="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] uppercase tracking-wider text-foreground-subtle"
        >
          Waiting for replay…
        </div>
      </Show>
    </div>
  );
}
