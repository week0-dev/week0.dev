import { useAluState } from "./state";

function NotGate() {
  return (
    <svg viewBox="0 0 60 36" style={{ width: "48px", height: "28px" }} aria-hidden="true">
      <polygon points="8,4 8,32 44,18" fill="none" stroke="currentColor" stroke-width="2" />
      <circle cx="48" cy="18" r="3" fill="none" stroke="currentColor" stroke-width="2" />
      <line x1="0" y1="18" x2="8" y2="18" stroke="currentColor" stroke-width="2" />
      <line x1="51" y1="18" x2="60" y2="18" stroke="currentColor" stroke-width="2" />
    </svg>
  );
}

function AndGate() {
  return (
    <svg viewBox="0 0 60 36" style={{ width: "48px", height: "28px" }} aria-hidden="true">
      <path d="M 8 4 L 8 32 L 28 32 A 14 14 0 0 0 28 4 Z" fill="none" stroke="currentColor" stroke-width="2" />
      <line x1="0" y1="12" x2="8" y2="12" stroke="currentColor" stroke-width="2" />
      <line x1="0" y1="24" x2="8" y2="24" stroke="currentColor" stroke-width="2" />
      <line x1="42" y1="18" x2="60" y2="18" stroke="currentColor" stroke-width="2" />
    </svg>
  );
}

function OrGate() {
  return (
    <svg viewBox="0 0 60 36" style={{ width: "48px", height: "28px" }} aria-hidden="true">
      <path
        d="M 6 4 Q 16 18 6 32 Q 26 32 42 18 Q 26 4 6 4 Z"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      />
      <line x1="0" y1="12" x2="12" y2="12" stroke="currentColor" stroke-width="2" />
      <line x1="0" y1="24" x2="12" y2="24" stroke="currentColor" stroke-width="2" />
      <line x1="42" y1="18" x2="60" y2="18" stroke="currentColor" stroke-width="2" />
    </svg>
  );
}

function GateRow(props: {
  gate: () => ReturnType<typeof NotGate>;
  name: string;
  blurb: string;
}) {
  return (
    <div style={{ display: "flex", "align-items": "center", gap: "12px" }}>
      <div style={{ "flex-shrink": 0 }}>{props.gate()}</div>
      <div style={{ "font-size": "13px", "line-height": "1.4" }}>
        <strong>{props.name}</strong> — {props.blurb}
      </div>
    </div>
  );
}

const NUMBER_WORDS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven",
  "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
];

export function SimpleControls() {
  const state = useAluState();
  const outputWord = () => NUMBER_WORDS[state.result().f] ?? String(state.result().f);
  const isAddPreset = () =>
    state.s() === 0b1001 && state.m() === 0 && state.cn() === 1;
  const loadAdd = () =>
    state.load({ a: 1, b: 2, s: 0b1001, m: 0, cn: 1 });

  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        gap: "16px",
        padding: "14px",
        "font-size": "14px",
        "line-height": "1.5",
        height: "100%",
        overflow: "auto",
        "box-sizing": "border-box",
      }}
    >
      <p style={{ margin: 0 }}>
        Don't try to make sense of the whole schematic — it's a few hundred
        logic gates wired together. But every single one of those gates is just
        one of these three shapes:
      </p>

      <div
        style={{
          display: "flex",
          "flex-direction": "column",
          gap: "10px",
          padding: "12px",
          border: "1px solid currentcolor",
          "border-color": "rgba(128, 128, 128, 0.3)",
          "border-radius": "6px",
        }}
      >
        <GateRow
          gate={() => <NotGate />}
          name="NOT"
          blurb="flips its input. 0 in, 1 out. 1 in, 0 out."
        />
        <GateRow
          gate={() => <AndGate />}
          name="AND"
          blurb="output is 1 only if both inputs are 1."
        />
        <GateRow
          gate={() => <OrGate />}
          name="OR"
          blurb="output is 1 if either input is 1."
        />
      </div>

      <div
        style={{
          display: "flex",
          "flex-direction": "column",
          gap: "8px",
          padding: "12px",
          border: "1px solid currentcolor",
          "border-color": "rgba(128, 128, 128, 0.3)",
          "border-radius": "6px",
        }}
      >
        <div style={{ "font-weight": 600 }}>Try it: 1 + 2</div>
        <div
          style={{
            display: "grid",
            "grid-template-columns": "auto auto auto",
            gap: "6px 10px",
            "align-items": "center",
            "font-family": "monospace",
          }}
        >
          <span>A</span>
          <span>=</span>
          <span>{state.a()}</span>
          <span>B</span>
          <span>=</span>
          <span>{state.b()}</span>
          <span>F</span>
          <span>=</span>
          <span>
            {state.result().f} <em style={{ opacity: 0.7 }}>({outputWord()})</em>
          </span>
        </div>
        <button
          type="button"
          onClick={loadAdd}
          disabled={isAddPreset() && state.a() === 1 && state.b() === 2}
          style={{
            "align-self": "flex-start",
            "font-size": "12px",
            padding: "4px 10px",
          }}
        >
          Reset to 1 + 2
        </button>
      </div>

      <p style={{ margin: 0, "font-size": "13px", opacity: 0.85 }}>
        Also: the top-right-most NOT gate (marked red on the schematic) is
        broken. The circuit still gets 1 + 2 = three right, because that
        particular gate doesn't contribute to this operation — a reminder that
        real hardware is forgiving when the broken part is off the active path.
      </p>
    </div>
  );
}
