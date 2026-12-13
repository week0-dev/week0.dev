/**
 * Pure pointer + keyboard helpers for `SeekBar`. No DOM state, no Solid —
 * just input → next-value math so the component file stays focused on
 * rendering + wiring.
 */

export type GestureConfig = {
  valueMs: number;
  maxMs: number;
  smallStepMs: number;
  largeStepMs: number;
};

/** Convert an X-pixel offset inside a track element to a clamped ms value. */
export function xToMs(
  clientX: number,
  trackRect: { left: number; width: number },
  maxMs: number,
): number {
  if (trackRect.width <= 0) return 0;
  const pct = (clientX - trackRect.left) / trackRect.width;
  return clamp(pct * maxMs, 0, maxMs);
}

/** Keyboard → delta decision tree. Returns the next value, or null when
 *  the key is not one we handle (caller should let it bubble). */
export function handleKeyboard(
  key: string,
  shiftKey: boolean,
  cfg: GestureConfig,
): number | null {
  switch (key) {
    case "ArrowLeft":
      return clamp(
        cfg.valueMs - (shiftKey ? cfg.largeStepMs : cfg.smallStepMs),
        0,
        cfg.maxMs,
      );
    case "ArrowRight":
      return clamp(
        cfg.valueMs + (shiftKey ? cfg.largeStepMs : cfg.smallStepMs),
        0,
        cfg.maxMs,
      );
    case "PageDown":
      return clamp(cfg.valueMs - cfg.largeStepMs, 0, cfg.maxMs);
    case "PageUp":
      return clamp(cfg.valueMs + cfg.largeStepMs, 0, cfg.maxMs);
    case "Home":
      return 0;
    case "End":
      return cfg.maxMs;
    default:
      return null;
  }
}

/** mm:ss format for aria-valuetext. */
export function formatMmSs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const mm = Math.floor(totalSeconds / 60);
  const ss = totalSeconds % 60;
  return `${mm.toString().padStart(2, "0")}:${ss.toString().padStart(2, "0")}`;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
