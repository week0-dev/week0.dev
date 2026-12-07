import { createEffect, onMount } from "solid-js";
import schematicRaw from "./schematic.svg?raw";
import wiresJson from "./wires.json";
import { netForPath, listGates } from "./netlist-sim";
import { type Bit, type SignalName } from "./signals";
import { PIN_MAP } from "./pin-map";
import { useAluState } from "./state";

const WIRE_SIGNAL: Record<string, SignalName> = wiresJson as Record<string, SignalName>;

/** SVG path id of the top-right NOT gate — marked broken via `brokenGateIds`. */
export const TOP_RIGHT_NOT_GATE_ID = "path92788-2-2";

export interface SchematicProps {
  highColor?: string;
  lowColor?: string;
  bgColor?: string;
  strokeWidth?: number;
  activeStrokeWidth?: number;
  /** Gate SVG path ids to visually mark as broken (dashed red). */
  brokenGateIds?: readonly string[];
}

const PIN_RADIUS = 1.6;

export function Schematic(props: SchematicProps) {
  const state = useAluState();
  const high = () => props.highColor ?? "#4ade80";
  const low = () => props.lowColor ?? "#000000";
  const bg = () => props.bgColor ?? "#ffffff";
  const strokeWidth = () => props.strokeWidth ?? 0.7;
  const activeStrokeWidth = () =>
    props.activeStrokeWidth ?? strokeWidth() * 2.4;
  const broken = () => new Set(props.brokenGateIds ?? []);

  const signals = () => state.result().signals;
  const netValues = () => state.netValues();
  const netlistGates = () => listGates();

  const toggleSignal = (sig: SignalName) => {
    if (sig === "m") return state.setM((state.m() ^ 1) as Bit);
    if (sig === "cn") return state.setCn((state.cn() ^ 1) as Bit);
    const match = /^([abs])([0-3])$/.exec(sig);
    if (!match) return;
    const [, name, i] = match;
    const idx = Number(i);
    if (name === "a") return state.setA(state.a() ^ (1 << idx));
    if (name === "b") return state.setB(state.b() ^ (1 << idx));
    return state.setS(state.s() ^ (1 << idx));
  };

  let svgHost!: HTMLDivElement;

  onMount(() => {
    const svg = svgHost.querySelector("svg");
    if (!svg) return;
    svg.setAttribute(
      "style",
      `background:${bg()};width:100%;height:auto;max-width:900px`,
    );
    svg.style.setProperty("background", bg());

    for (const el of Array.from(
      svg.querySelectorAll("path, circle"),
    ) as SVGElement[]) {
      el.style.strokeWidth = String(strokeWidth());
    }

    const wireEls = Array.from(
      svg.querySelectorAll("path, circle"),
    ) as SVGElement[];

    const paint = (el: SVGElement, v: Bit | undefined) => {
      const high1 = v === 1;
      const color = high1 ? high() : low();
      el.style.stroke = color;
      el.style.strokeWidth = String(
        high1 ? activeStrokeWidth() : strokeWidth(),
      );
      if (/fill\s*:\s*#000/.test(el.getAttribute("style") ?? ""))
        el.style.fill = color;
    };
    const applyColor = (el: SVGElement, signal: SignalName) =>
      paint(el, signals()[signal]);

    const gateIds = new Set(netlistGates().map((g) => g.id));

    for (const el of wireEls) {
      if (!el.id) continue;
      if (gateIds.has(el.id)) continue;
      createEffect(() => {
        const signalOverride = WIRE_SIGNAL[el.id];
        if (signalOverride) {
          applyColor(el, signalOverride);
          return;
        }
        const net = netForPath(el.id);
        const v = net ? netValues().get(net) : undefined;
        paint(el, v);
      });
    }

    const tintActive = (hex: string) => hex + "66";
    for (const g of netlistGates()) {
      if (!g.output) continue;
      const el = svg.querySelector(
        `#${CSS.escape(g.id)}`,
      ) as SVGElement | null;
      if (!el) continue;
      createEffect(() => {
        if (broken().has(g.id)) {
          // Visually mark as broken: red dashed outline, no fill.
          el.style.fill = "#ffffff";
          el.style.stroke = "#dc2626";
          el.style.strokeWidth = String(activeStrokeWidth());
          el.style.strokeDasharray = "1.5 1";
          return;
        }
        const v = netValues().get(g.output!);
        const active = v === 1;
        el.style.fill = active ? tintActive(high()) : "#ffffff";
        el.style.stroke = active ? high() : "#000000";
        el.style.strokeWidth = String(
          active ? activeStrokeWidth() : strokeWidth(),
        );
        el.style.strokeDasharray = "";
      });
    }

    for (const [textId, meta] of Object.entries(PIN_MAP)) {
      const textEl = svg.querySelector(`#${textId}`) as SVGTextElement | null;
      if (!textEl) continue;
      const x = Number(textEl.getAttribute("x"));
      const y = Number(textEl.getAttribute("y"));
      if (Number.isNaN(x) || Number.isNaN(y)) continue;

      let cx = x + 2;
      let cy = y - 4;
      if (meta.kind === "output") cy = y + 2;
      if (/^s[0-3]$/.test(meta.signal)) {
        cx = x - 3;
        cy = y - 1;
      }

      const dot = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "circle",
      );
      dot.setAttribute("cx", String(cx));
      dot.setAttribute("cy", String(cy));
      dot.setAttribute("r", String(PIN_RADIUS));
      dot.setAttribute("data-signal", meta.signal);
      dot.setAttribute("data-kind", meta.kind);
      dot.setAttribute("stroke", low());
      dot.setAttribute("stroke-width", "0.4");
      if (meta.kind === "input") {
        dot.style.cursor = "pointer";
        dot.addEventListener("click", () => toggleSignal(meta.signal));
      } else {
        dot.style.pointerEvents = "none";
      }
      svg.appendChild(dot);

      createEffect(() => {
        const v = signals()[meta.signal];
        const fill = v === 1 ? high() : low();
        dot.setAttribute("fill", fill);
        textEl.style.fill = fill;
      });
    }
  });

  return (
    <div
      ref={svgHost}
      innerHTML={schematicRaw}
      style={{
        width: "100%",
        height: "100%",
        background: bg(),
        padding: "8px",
        "box-sizing": "border-box",
        overflow: "auto",
      }}
    />
  );
}
