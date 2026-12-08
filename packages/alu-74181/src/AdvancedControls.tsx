import { For } from "solid-js";
import type { Bit } from "./signals";
import { functionLabel } from "./pin-map";
import { useAluState } from "./state";

function clamp(n: number, lo: number, hi: number): number {
  if (Number.isNaN(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

const nib = (v: number) => (v & 0xf).toString(2).padStart(4, "0");

function BitChecks(props: { value: number; set: (v: number) => void }) {
  return (
    <div style={{ display: "flex", gap: "4px" }}>
      <For each={[3, 2, 1, 0]}>
        {(i) => (
          <label
            style={{
              display: "inline-flex",
              "align-items": "center",
              gap: "2px",
              "font-family": "monospace",
            }}
          >
            <span style={{ opacity: 0.6 }}>{i}</span>
            <input
              type="checkbox"
              checked={((props.value >> i) & 1) === 1}
              onChange={() => props.set(props.value ^ (1 << i))}
            />
          </label>
        )}
      </For>
    </div>
  );
}

export function AdvancedControls() {
  const state = useAluState();
  const fBits = () => state.result().f.toString(2).padStart(4, "0");
  const opName = () => functionLabel(state.s(), state.m(), state.cn());

  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        gap: "12px",
        padding: "12px",
        "font-size": "13px",
        "line-height": "1.4",
        height: "100%",
        overflow: "auto",
        "box-sizing": "border-box",
      }}
    >
      <label
        style={{ display: "flex", "flex-direction": "column", gap: "4px" }}
      >
        <span>Mode (M)</span>
        <select
          value={state.m()}
          onChange={(e) =>
            state.setM((Number(e.currentTarget.value) & 1) as Bit)
          }
        >
          <option value={0}>0 — Arithmetic</option>
          <option value={1}>1 — Logic</option>
        </select>
      </label>

      <label
        style={{ display: "flex", "flex-direction": "column", gap: "4px" }}
      >
        <span>Function select (S)</span>
        <div style={{ display: "flex", gap: "8px", "align-items": "center" }}>
          <input
            type="number"
            min={0}
            max={15}
            value={state.s()}
            onInput={(e) =>
              state.setS(clamp(Number(e.currentTarget.value), 0, 15))
            }
            style={{ width: "60px" }}
          />
          <BitChecks value={state.s()} set={state.setS} />
        </div>
        <code style={{ "font-size": "12px", opacity: 0.75 }}>
          S = {nib(state.s())} → F = {opName()}
        </code>
      </label>

      <label
        style={{ display: "flex", "flex-direction": "column", gap: "4px" }}
      >
        <span>Carry in (Cn)</span>
        <div style={{ display: "flex", gap: "8px", "align-items": "center" }}>
          <input
            type="checkbox"
            checked={state.cn() === 0}
            onChange={(e) =>
              state.setCn((e.currentTarget.checked ? 0 : 1) as Bit)
            }
          />
          <code style={{ "font-size": "12px" }}>
            Cn = {state.cn()} ({state.cn() === 1 ? "no carry" : "+1 carry"})
          </code>
        </div>
      </label>

      <label
        style={{ display: "flex", "flex-direction": "column", gap: "4px" }}
      >
        <span>A</span>
        <div style={{ display: "flex", gap: "8px", "align-items": "center" }}>
          <input
            type="number"
            min={0}
            max={15}
            value={state.a()}
            onInput={(e) =>
              state.setA(clamp(Number(e.currentTarget.value), 0, 15))
            }
            style={{ width: "60px" }}
          />
          <BitChecks value={state.a()} set={state.setA} />
          <code style={{ "font-size": "12px", opacity: 0.75 }}>
            {nib(state.a())}
          </code>
        </div>
      </label>

      <label
        style={{ display: "flex", "flex-direction": "column", gap: "4px" }}
      >
        <span>B</span>
        <div style={{ display: "flex", gap: "8px", "align-items": "center" }}>
          <input
            type="number"
            min={0}
            max={15}
            value={state.b()}
            onInput={(e) =>
              state.setB(clamp(Number(e.currentTarget.value), 0, 15))
            }
            style={{ width: "60px" }}
          />
          <BitChecks value={state.b()} set={state.setB} />
          <code style={{ "font-size": "12px", opacity: 0.75 }}>
            {nib(state.b())}
          </code>
        </div>
      </label>

      <hr
        style={{
          width: "100%",
          border: "none",
          "border-top": "1px solid currentcolor",
          opacity: 0.15,
        }}
      />

      <div
        style={{
          display: "grid",
          "grid-template-columns": "auto 1fr",
          gap: "6px 12px",
          "font-family": "monospace",
          "font-size": "13px",
        }}
      >
        <strong>F</strong>
        <span>
          {state.result().f} ({fBits()})
        </span>
        <strong>Cn+4</strong>
        <span>
          {state.result().cout}{" "}
          {state.result().cout === 1 ? "(carry)" : "(no carry)"}
        </span>
        <strong>P</strong>
        <span>{state.result().pOut}</span>
        <strong>G</strong>
        <span>{state.result().gOut}</span>
        <strong>A = B</strong>
        <span>{state.result().aeqb}</span>
      </div>
    </div>
  );
}
