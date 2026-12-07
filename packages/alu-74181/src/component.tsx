import { createMemo, createSignal, onCleanup, onMount } from "solid-js";
import {
  Workbench,
  split,
  stack,
  type PanelLayout,
  type PanelRegistry,
} from "@week0/workbench";
import { Schematic, TOP_RIGHT_NOT_GATE_ID } from "./Schematic";
import { AdvancedControls } from "./AdvancedControls";
import { SimpleControls } from "./SimpleControls";
import { AluStateProvider, createAluState } from "./state";

export interface ALU74181Props {
  highColor?: string;
  lowColor?: string;
  bgColor?: string;
  /** stroke width applied to inactive (low) wires. Default 0.7. */
  strokeWidth?: number;
  /** stroke width applied to active (high) wires. Default strokeWidth × 2.4. */
  activeStrokeWidth?: number;
  /**
   * Viewport width below which the layout collapses from side-by-side
   * (schematic + controls) to stacked (schematic on top). Default 720px.
   */
  narrowBreakpoint?: number;
}

export function ALU74181(props: ALU74181Props = {}) {
  const state = createAluState({ a: 1, b: 2, s: 0b1001, m: 0, cn: 1 });
  const [narrow, setNarrow] = createSignal(false);
  let hostRef!: HTMLDivElement;

  onMount(() => {
    const breakpoint = () => props.narrowBreakpoint ?? 720;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0].contentRect.width;
      setNarrow(w > 0 && w < breakpoint());
    });
    ro.observe(hostRef);
    onCleanup(() => ro.disconnect());
  });

  const registry: PanelRegistry = {
    schematic: {
      title: "Schematic",
      content: () => (
        <Schematic
          highColor={props.highColor}
          lowColor={props.lowColor}
          bgColor={props.bgColor}
          strokeWidth={props.strokeWidth}
          activeStrokeWidth={props.activeStrokeWidth}
          brokenGateIds={[TOP_RIGHT_NOT_GATE_ID]}
        />
      ),
    },
    simple: {
      title: "Simple",
      content: () => <SimpleControls />,
    },
    advanced: {
      title: "Advanced",
      content: () => <AdvancedControls />,
    },
  };

  const [layout, setLayout] = createSignal<PanelLayout>(buildLayout(false));

  // Rebuild only when orientation actually crosses — preserves user-adjusted
  // sizes and tab focus inside a single orientation.
  const effectiveLayout = createMemo<PanelLayout>(() => {
    const target = narrow();
    const current = layout();
    if (
      current.kind === "split" &&
      ((target && current.direction === "vertical") ||
        (!target && current.direction === "horizontal"))
    ) {
      return current;
    }
    const rebuilt = buildLayout(target);
    setLayout(rebuilt);
    return rebuilt;
  });

  return (
    <AluStateProvider value={state}>
      <div
        ref={hostRef}
        style={{
          width: "100%",
          height: "100%",
          "min-height": "480px",
          display: "flex",
        }}
      >
        <Workbench
          layout={effectiveLayout()}
          registry={registry}
          onLayoutChange={setLayout}
        />
      </div>
    </AluStateProvider>
  );
}

function buildLayout(narrow: boolean): PanelLayout {
  return split(
    narrow ? "vertical" : "horizontal",
    [
      stack(["schematic"], "schematic", "wb-schematic"),
      stack(["simple", "advanced"], "simple", "wb-controls"),
    ],
    narrow ? [55, 45] : [65, 35],
    "wb-root",
  );
}
