import { onCleanup, onMount, type JSX } from "solid-js";
import tileFieldUrl from "@week0/assets/tile-field.svg?url";

const SIZE = 5;
const SHIFT_PX = 5;

export type PracticeFieldProps = {
  class?: string;
};

/**
 * Renders a square tile-grid onto a canvas. Sized via CSS container
 * queries: the parent must declare `container-type: size` so the
 * field can use `min(100cqw, 100cqh)` to compute "largest square
 * that fits." No workbench coupling, no JS measurement of the
 * parent — the browser handles sizing.
 *
 * The internal ResizeObserver watches this component's own box and
 * exists only to re-rasterize the canvas at the current DPR when
 * the CSS size changes. It's a leaf; it never writes back to the
 * parent chain.
 */
export function PracticeField(props: PracticeFieldProps): JSX.Element {
  let containerRef!: HTMLDivElement;
  let canvasRef!: HTMLCanvasElement;

  onMount(() => {
    const img = new Image();
    let ready = false;

    const draw = () => {
      if (!ready) return;
      const rect = containerRef.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = window.devicePixelRatio || 1;
      const w = rect.width;
      const h = rect.height;
      canvasRef.width = Math.round(w * dpr);
      canvasRef.height = Math.round(h * dpr);
      canvasRef.style.width = `${w}px`;
      canvasRef.style.height = `${h}px`;
      const ctx = canvasRef.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);
      const tile = w / SIZE;
      const startX = (SHIFT_PX % tile) - tile;
      const startY = (SHIFT_PX % tile) - tile;
      for (let y = startY; y < h; y += tile) {
        for (let x = startX; x < w; x += tile) {
          ctx.drawImage(img, x, y, tile, tile);
        }
      }
    };

    img.onload = () => {
      ready = true;
      draw();
    };
    img.src = tileFieldUrl;

    const ro = new ResizeObserver(() => draw());
    ro.observe(containerRef);
    onCleanup(() => ro.disconnect());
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
