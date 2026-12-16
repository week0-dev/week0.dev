import { createEffect, onCleanup, onMount, type JSX } from "solid-js";
import tileFieldUrl from "@week0/assets/tile-field.svg?url";
import {
  DEFAULT_CONFIG,
  type PracticeFieldSnapshot,
  type Robot,
} from "./types";

const SHIFT_PX = 5;

export type PracticeFieldProps = {
  class?: string;
  /** Optional live snapshot. When present, robot glyphs are drawn on
   *  top of the tile grid; the canvas re-rasterises on every change
   *  (cheap — single-digit robot counts expected). When omitted,
   *  the component renders the bare tile grid, which is the right
   *  default for storybook and standalone use. */
  snapshot?: PracticeFieldSnapshot;
};

/**
 * Renders the practice-field tile grid onto a canvas, with optional
 * robot overlays sourced from a `PracticeFieldSnapshot`. Sized via CSS
 * container queries: the parent must declare `container-type: size` so
 * the field can use `min(100cqw, 100cqh)` to compute "largest square
 * that fits."
 *
 * The internal ResizeObserver watches this component's own box and
 * exists only to re-rasterize the canvas at the current DPR when the
 * CSS size changes. A `createEffect` tracking `props.snapshot` repaints
 * on state updates. It's a leaf; it never writes back to the parent
 * chain.
 */
export function PracticeField(props: PracticeFieldProps): JSX.Element {
  let containerRef!: HTMLDivElement;
  let canvasRef!: HTMLCanvasElement;

  let tileImg: HTMLImageElement | null = null;
  let tileReady = false;

  const draw = (): void => {
    if (!tileImg || !tileReady) return;
    const rect = containerRef.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const config = props.snapshot?.config ?? DEFAULT_CONFIG;
    const tilesWide = config.tilesWide;
    const tilesTall = config.tilesTall;
    const dpr = window.devicePixelRatio || 1;
    const w = rect.width;
    const h = rect.height;
    canvasRef.width = Math.round(w * dpr);
    canvasRef.height = Math.round(h * dpr);
    canvasRef.style.width = `${w}px`;
    canvasRef.style.height = `${h}px`;

    const ctx = canvasRef.getContext("2d");
    if (!ctx) return;
    ctx.resetTransform();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Field is drawn as a square: smallest of the two dims.
    const fieldPx = Math.min(w, h);
    const tilePxW = fieldPx / tilesWide;
    const tilePxH = fieldPx / tilesTall;
    const startX = (SHIFT_PX % tilePxW) - tilePxW;
    const startY = (SHIFT_PX % tilePxH) - tilePxH;
    for (let y = startY; y < h; y += tilePxH) {
      for (let x = startX; x < w; x += tilePxW) {
        ctx.drawImage(tileImg, x, y, tilePxW, tilePxH);
      }
    }

    const robots = props.snapshot?.state.robots;
    if (robots && robots.length > 0) {
      for (const robot of robots) {
        drawRobot(ctx, robot, tilePxW, tilePxH);
      }
    }
  };

  onMount(() => {
    const img = new Image();
    img.onload = () => {
      tileImg = img;
      tileReady = true;
      draw();
    };
    img.src = tileFieldUrl;

    const ro = new ResizeObserver(() => draw());
    ro.observe(containerRef);
    onCleanup(() => ro.disconnect());
  });

  // Track the snapshot's `tick` so Solid re-runs the effect on every
  // ingested event. Reading `.state.tick` keeps the dependency narrow
  // — swapping config alone also rebumps via the enclosing snapshot
  // identity, so both paths repaint.
  createEffect(() => {
    void props.snapshot?.state.tick;
    void props.snapshot?.config;
    draw();
  });

  return (
    <div
      ref={containerRef}
      class={`relative ${props.class ?? ""}`}
      style={{
        width: "min(100cqw, 100cqh)",
        height: "min(100cqw, 100cqh)",
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        class="absolute inset-0 h-full w-full"
      />
    </div>
  );
}

function drawRobot(
  ctx: CanvasRenderingContext2D,
  robot: Robot,
  tilePxW: number,
  tilePxH: number,
): void {
  const cx = (robot.x + 0.5) * tilePxW;
  const cy = (robot.y + 0.5) * tilePxH;
  const radius = Math.min(tilePxW, tilePxH) * 0.35;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(robot.heading);

  // Body. The two kinds are visually distinguished by fill color so
  // the lesson's screenshots are legible even without the icon cache.
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = robot.type === "arm" ? "#5b8def" : "#f28e2b";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
  ctx.stroke();

  // Heading indicator — short line from center toward +x in local
  // coords (post-rotate), making it obvious which way "forward" is.
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(radius, 0);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.75)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}
