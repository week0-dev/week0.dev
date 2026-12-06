import type { ReplayEvent } from "@learnrobotics/events";

const BAR_HEIGHT = 56;

export type TimelineColors = {
  outline: string;
  waveform: string;
  tickMinor: string;
  tickMajor: string;
  tickLabel: string;
  highlightEditor: string;
  highlightMdx: string;
  highlightOther: string;
  autoPauseButton: string;
  autoPauseEdit: string;
  marker: string;
  playhead: string;
};

export type TimelineState = {
  /** Left edge of the visible window, ms from recording start. */
  startMs: number;
  /** Width of the visible window, ms. */
  spanMs: number;
  /** Total recording length, ms. Used only for label math. */
  durationMs: number;
  /** Playhead position, ms. */
  currentMs: number;
  /** Pre-sampled waveform amplitudes, 0..1, one per display column.
   *  Length = canvas CSS width in pixels (not backing-store width). */
  peaks: Float32Array | null;
  /** All events in the recording — filtered by the draw routine. */
  events: readonly ReplayEvent[];
  colors: TimelineColors;
};

function timeToX(
  barLeft: number,
  barWidth: number,
  state: TimelineState,
  ms: number,
): number {
  const fraction = (ms - state.startMs) / state.spanMs;
  return barLeft + barWidth * fraction;
}

function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Target prefix → bar color. Falls through to `highlightOther`. */
function highlightColor(target: string, c: TimelineColors): string {
  if (target.startsWith("editor:")) return c.highlightEditor;
  if (target.startsWith("mdx:")) return c.highlightMdx;
  return c.highlightOther;
}

export function drawTimeline(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  state: TimelineState,
): void {
  // Canvas is DPR-scaled by the caller; draw in CSS pixel space.
  const cssW = canvas.width / (window.devicePixelRatio || 1);
  const cssH = canvas.height / (window.devicePixelRatio || 1);

  const padding = Math.max(4, (cssH - BAR_HEIGHT) / 2);
  const barLeft = padding;
  const barRight = cssW - padding;
  const barWidth = barRight - barLeft;
  const barTop = padding;
  const barBottom = padding + BAR_HEIGHT;
  const barMid = padding + BAR_HEIGHT / 2;
  const radius = BAR_HEIGHT / 8;

  ctx.clearRect(0, 0, cssW, cssH);
  if (barWidth <= 0 || state.spanMs <= 0) return;

  // Container outline
  ctx.strokeStyle = state.colors.outline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(barLeft, barTop, barWidth, BAR_HEIGHT, radius);
  ctx.stroke();

  // Waveform peaks — symmetric around the midline, low-opacity so markers
  // stay legible on top. We only render peaks that fall inside the visible
  // window; `peaks` is one sample per CSS pixel column of the FULL canvas
  // width, independent of the current zoom.
  if (state.peaks && state.peaks.length > 0) {
    const peaksLen = state.peaks.length;
    ctx.save();
    ctx.beginPath();
    ctx.rect(barLeft, barTop + 2, barWidth, BAR_HEIGHT - 4);
    ctx.clip();
    ctx.strokeStyle = state.colors.waveform;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.45;
    const maxAmp = (BAR_HEIGHT - 8) / 2;
    const durationMs = Math.max(state.durationMs, 1);
    for (let col = 0; col < barWidth; col++) {
      // Map column (CSS px) → playback ms at the window, then → peak bin
      // (0..peaksLen) across the full recording length.
      const ms = state.startMs + (col / barWidth) * state.spanMs;
      if (ms < 0 || ms > durationMs) continue;
      const bin = Math.floor((ms / durationMs) * peaksLen);
      if (bin < 0 || bin >= peaksLen) continue;
      const amp = state.peaks[bin];
      if (amp <= 0) continue;
      const h = amp * maxAmp;
      const x = barLeft + col;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, barMid - h);
      ctx.lineTo(x + 0.5, barMid + h);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Tick marks — every second within the visible window; major (and
  // labeled) every 5s.
  const startSec = Math.floor(state.startMs / 1000);
  const endSec = Math.ceil((state.startMs + state.spanMs) / 1000);
  for (let s = startSec; s <= endSec; s++) {
    if (s <= 0) continue;
    const x = timeToX(barLeft, barWidth, state, s * 1000);
    if (x <= barLeft + 1 || x >= barRight - 1) continue;

    const isMajor = s % 5 === 0;
    const tickH = isMajor ? BAR_HEIGHT * 0.3 : BAR_HEIGHT * 0.15;

    ctx.strokeStyle = isMajor ? state.colors.tickMajor : state.colors.tickMinor;
    ctx.lineWidth = isMajor ? 1.5 : 1;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, barMid - tickH / 2);
    ctx.lineTo(x, barMid + tickH / 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (isMajor) {
      ctx.fillStyle = state.colors.tickLabel;
      ctx.font = "10px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(formatTime(s * 1000), x, barTop + 2);
    }
  }

  // Event layers: highlights (top band), markers (midline dots),
  // auto-pause (bottom flags). Draw highlights first so dots sit on top.
  const highlightTop = barTop + 6;
  const highlightBandH = Math.max(6, BAR_HEIGHT * 0.22);

  for (const ev of state.events) {
    if (ev.type !== "highlight") continue;
    const tStart = ev.t;
    const durationMs = ev.durationMs ?? 0;
    const tEnd = tStart + durationMs;
    if (tEnd < state.startMs || tStart > state.startMs + state.spanMs) continue;

    const xStart = timeToX(barLeft, barWidth, state, tStart);
    const color = highlightColor(ev.target, state.colors);

    if (durationMs > 0) {
      const xEnd = timeToX(barLeft, barWidth, state, tEnd);
      const w = Math.max(1, xEnd - xStart);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.roundRect(xStart, highlightTop, w, highlightBandH, 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(xStart, highlightTop);
      ctx.lineTo(xStart, highlightTop + highlightBandH);
      ctx.stroke();
    }
  }

  // Marker dots (filled circles mid-height).
  for (const ev of state.events) {
    if (ev.type !== "marker") continue;
    if (ev.t < state.startMs || ev.t > state.startMs + state.spanMs) continue;
    const x = timeToX(barLeft, barWidth, state, ev.t);
    ctx.fillStyle = state.colors.marker;
    ctx.beginPath();
    ctx.arc(x, barMid, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Auto-pause flags — triangle at bottom edge, color by resume mode.
  for (const ev of state.events) {
    if (ev.type !== "auto-pause") continue;
    if (ev.t < state.startMs || ev.t > state.startMs + state.spanMs) continue;
    const x = timeToX(barLeft, barWidth, state, ev.t);
    const color =
      ev.resumeOn === "edit"
        ? state.colors.autoPauseEdit
        : state.colors.autoPauseButton;
    const flag = 6;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - flag, barBottom);
    ctx.lineTo(x + flag, barBottom);
    ctx.lineTo(x, barBottom - flag);
    ctx.closePath();
    ctx.fill();
    // Thin stem so the flag reads connected to the timeline even at zoom.
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, barBottom - flag);
    ctx.lineTo(x, barTop + highlightBandH + 8);
    ctx.stroke();
  }

  // Playhead — only draw if it's in view.
  const px = timeToX(barLeft, barWidth, state, state.currentMs);
  if (px >= barLeft && px <= barRight) {
    ctx.strokeStyle = state.colors.playhead;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, barTop + 1);
    ctx.lineTo(px, barBottom - 1);
    ctx.stroke();

    const tw = 5;
    ctx.fillStyle = state.colors.playhead;
    ctx.beginPath();
    ctx.moveTo(px - tw, barTop);
    ctx.lineTo(px + tw, barTop);
    ctx.lineTo(px, barTop + tw);
    ctx.closePath();
    ctx.fill();
  }
}

export { BAR_HEIGHT };
