import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";

export type CoordinateGridProps = {
  /** Number of cells wide. The grid has (width + 1) vertical lines. */
  width: number;
  /** Number of cells tall. The grid has (height + 1) horizontal lines. */
  height: number;
  /** Origin position in intersection coordinates. Default: (0, 0). */
  center?: { x: number; y: number };
  /** Direction in which X labels grow. Default: "right". */
  xDirection?: "right" | "left";
  /** Direction in which Y labels grow. Default: "down". */
  yDirection?: "down" | "up";
  /** Initial pointer position in intersection coordinates. Defaults to the origin. */
  initialPointer?: { x: number; y: number };
  /** Size of one grid cell in pixels. Default: 36. */
  cellSize?: number;
  /** Whether to render the numeric axis labels. Default: true. */
  showLabels?: boolean;
};

const DEFAULT_CELL = 36;
const PAD_LEFT = 44;
const PAD_TOP = 28;
const PAD_RIGHT = 18;
const PAD_BOTTOM = 14;

export function CoordinateGrid(props: CoordinateGridProps) {
  const cell = () => props.cellSize ?? DEFAULT_CELL;
  const xDir = () => props.xDirection ?? "right";
  const yDir = () => props.yDirection ?? "down";
  const cx = () => props.center?.x ?? 0;
  const cy = () => props.center?.y ?? 0;
  const showLabels = () => props.showLabels ?? true;

  const svgW = createMemo(() => PAD_LEFT + props.width * cell() + PAD_RIGHT);
  const svgH = createMemo(() => PAD_TOP + props.height * cell() + PAD_BOTTOM);

  const [pointer, setPointer] = createSignal(
    props.initialPointer ?? { x: cx(), y: cy() },
  );
  const [dragging, setDragging] = createSignal(false);

  const xPx = (i: number) => PAD_LEFT + i * cell();
  const yPx = (j: number) => PAD_TOP + j * cell();

  const labelAtCol = (i: number) => (xDir() === "right" ? i - cx() : cx() - i);
  const labelAtRow = (j: number) => (yDir() === "down" ? j - cy() : cy() - j);

  const outerR = () => Math.max(cell() * 0.3, 5);
  const crossLen = () => Math.max(cell() * 0.5, 8);
  const innerR = () => Math.max(cell() * 0.08, 1.75);

  let svgRef: SVGSVGElement | undefined;

  function clientToIntersection(clientX: number, clientY: number) {
    if (!svgRef) return null;
    const pt = svgRef.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svgRef.getScreenCTM();
    if (!ctm) return null;
    const p = pt.matrixTransform(ctm.inverse());
    const i = Math.max(
      0,
      Math.min(props.width, Math.round((p.x - PAD_LEFT) / cell())),
    );
    const j = Math.max(
      0,
      Math.min(props.height, Math.round((p.y - PAD_TOP) / cell())),
    );
    return { x: i, y: j };
  }

  function onMove(ev: PointerEvent) {
    if (!dragging()) return;
    const next = clientToIntersection(ev.clientX, ev.clientY);
    if (next) setPointer(next);
  }
  function onUp() {
    setDragging(false);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  }
  function onDown(ev: PointerEvent) {
    ev.preventDefault();
    setDragging(true);
    const next = clientToIntersection(ev.clientX, ev.clientY);
    if (next) setPointer(next);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  onCleanup(() => {
    if (typeof window !== "undefined") {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    }
  });

  const cols = createMemo(() =>
    Array.from({ length: props.width + 1 }, (_, i) => i),
  );
  const rows = createMemo(() =>
    Array.from({ length: props.height + 1 }, (_, j) => j),
  );

  const originInGrid = () =>
    cx() >= 0 && cx() <= props.width && cy() >= 0 && cy() <= props.height;

  const labelFlipX = () => pointer().x > props.width * 0.7;
  const labelFlipY = () => pointer().y < props.height * 0.3;

  const pointerLabel = () => {
    const p = pointer();
    return `(${labelAtCol(p.x)}, ${labelAtRow(p.y)})`;
  };

  return (
    <div class="not-prose my-6 flex justify-center">
      <svg
        ref={svgRef}
        width={svgW()}
        height={svgH()}
        viewBox={`0 0 ${svgW()} ${svgH()}`}
        class="cursor-crosshair touch-none select-none"
        onPointerDown={onDown}
      >
        <g class="text-accent-primary" stroke="currentColor">
          <For each={cols()}>
            {(i) => (
              <line
                x1={xPx(i)}
                y1={yPx(0)}
                x2={xPx(i)}
                y2={yPx(props.height)}
                stroke-width={1}
                stroke-opacity={0.35}
              />
            )}
          </For>
          <For each={rows()}>
            {(j) => (
              <line
                x1={xPx(0)}
                y1={yPx(j)}
                x2={xPx(props.width)}
                y2={yPx(j)}
                stroke-width={1}
                stroke-opacity={0.35}
              />
            )}
          </For>
        </g>

        <Show when={originInGrid()}>
          <circle
            class="text-accent-primary"
            cx={xPx(cx())}
            cy={yPx(cy())}
            r={2.5}
            fill="currentColor"
            fill-opacity={0.9}
          />
        </Show>

        <Show when={showLabels()}>
          <g
            class="text-foreground-muted"
            fill="currentColor"
            font-size="11"
            font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            <For each={cols()}>
              {(i) => (
                <text x={xPx(i)} y={PAD_TOP - 10} text-anchor="middle">
                  {labelAtCol(i)}
                </text>
              )}
            </For>
            <For each={rows()}>
              {(j) => (
                <text
                  x={PAD_LEFT - 12}
                  y={yPx(j)}
                  text-anchor="end"
                  dominant-baseline="middle"
                >
                  {labelAtRow(j)}
                </text>
              )}
            </For>
          </g>
        </Show>

        <g
          class="text-accent-primary"
          transform={`translate(${xPx(pointer().x)}, ${yPx(pointer().y)})`}
        >
          <circle
            r={outerR()}
            fill="none"
            stroke="currentColor"
            stroke-width={1.5}
          />
          <line
            x1={-crossLen()}
            y1={0}
            x2={-innerR() * 1.5}
            y2={0}
            stroke="currentColor"
            stroke-width={1.5}
          />
          <line
            x1={innerR() * 1.5}
            y1={0}
            x2={crossLen()}
            y2={0}
            stroke="currentColor"
            stroke-width={1.5}
          />
          <line
            x1={0}
            y1={-crossLen()}
            x2={0}
            y2={-innerR() * 1.5}
            stroke="currentColor"
            stroke-width={1.5}
          />
          <line
            x1={0}
            y1={innerR() * 1.5}
            x2={0}
            y2={crossLen()}
            stroke="currentColor"
            stroke-width={1.5}
          />
          <circle r={innerR()} fill="currentColor" />
          <text
            x={labelFlipX() ? -(outerR() + 6) : outerR() + 6}
            y={labelFlipY() ? outerR() + 14 : -(outerR() + 6)}
            text-anchor={labelFlipX() ? "end" : "start"}
            dominant-baseline="middle"
            fill="currentColor"
            stroke="var(--color-background)"
            stroke-width="3"
            paint-order="stroke"
            font-size="12"
            font-weight="600"
            font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {pointerLabel()}
          </text>
        </g>
      </svg>
    </div>
  );
}
