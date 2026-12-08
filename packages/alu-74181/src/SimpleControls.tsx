import type { Bit } from "./signals";
import { useAluState } from "./state";

function NotGate() {
  return (
    <svg
      viewBox="0 0 60 36"
      style={{ width: "48px", height: "28px" }}
      aria-hidden="true"
    >
      <polygon
        points="8,4 8,32 44,18"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      />
      <circle
        cx="48"
        cy="18"
        r="3"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      />
      <line
        x1="0"
        y1="18"
        x2="8"
        y2="18"
        stroke="currentColor"
        stroke-width="2"
      />
      <line
        x1="51"
        y1="18"
        x2="60"
        y2="18"
        stroke="currentColor"
        stroke-width="2"
      />
    </svg>
  );
}

function AndGate() {
  return (
    <svg
      viewBox="0 0 60 36"
      style={{ width: "48px", height: "28px" }}
      aria-hidden="true"
    >
      <path
        d="M 8 4 L 8 32 L 28 32 A 14 14 0 0 0 28 4 Z"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      />
      <line
        x1="0"
        y1="12"
        x2="8"
        y2="12"
        stroke="currentColor"
        stroke-width="2"
      />
      <line
        x1="0"
        y1="24"
        x2="8"
        y2="24"
        stroke="currentColor"
        stroke-width="2"
      />
      <line
        x1="42"
        y1="18"
        x2="60"
        y2="18"
        stroke="currentColor"
        stroke-width="2"
      />
    </svg>
  );
}

function OrGate() {
  return (
    <svg
      viewBox="0 0 60 36"
      style={{ width: "48px", height: "28px" }}
      aria-hidden="true"
    >
      <path
        d="M 6 4 Q 16 18 6 32 Q 26 32 42 18 Q 26 4 6 4 Z"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      />
      <line
        x1="0"
        y1="12"
        x2="12"
        y2="12"
        stroke="currentColor"
        stroke-width="2"
      />
      <line
        x1="0"
        y1="24"
        x2="12"
        y2="24"
        stroke="currentColor"
        stroke-width="2"
      />
      <line
        x1="42"
        y1="18"
        x2="60"
        y2="18"
        stroke="currentColor"
        stroke-width="2"
      />
    </svg>
  );
}

const REFERENCE: ReadonlyArray<{
  name: string;
  blurb: string;
  gate: () => ReturnType<typeof NotGate>;
}> = [
  {
    name: "NOT",
    blurb: "flips its input. 0 in, 1 out. 1 in, 0 out.",
    gate: () => <NotGate />,
  },
  {
    name: "AND",
    blurb: "output is 1 only if both inputs are 1.",
    gate: () => <AndGate />,
  },
  {
    name: "OR",
    blurb: "output is 1 if either input is 1.",
    gate: () => <OrGate />,
  },
];

type Operation = {
  readonly label: string;
  readonly formula: string;
  readonly s: number;
  readonly m: Bit;
};

const OPERATIONS: readonly Operation[] = [
  { label: "NOT A", formula: "~A", s: 0x0, m: 1 },
  { label: "A AND B", formula: "A & B", s: 0xb, m: 1 },
  { label: "A OR B", formula: "A | B", s: 0xe, m: 1 },
];

export function SimpleControls() {
  const state = useAluState();
  const isActive = (op: Operation) => state.s() === op.s && state.m() === op.m;
  const apply = (op: Operation) => state.load({ s: op.s, m: op.m });

  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        gap: "16px",
        padding: "14px",
        height: "100%",
        overflow: "auto",
        "box-sizing": "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          "flex-direction": "column",
          gap: "10px",
          padding: "12px",
          border: "1px solid rgba(128, 128, 128, 0.3)",
          "border-radius": "6px",
        }}
      >
        {REFERENCE.map((r) => (
          <div
            style={{ display: "flex", "align-items": "center", gap: "12px" }}
          >
            <div style={{ "flex-shrink": 0 }}>{r.gate()}</div>
            <div style={{ "font-size": "13px", "line-height": "1.4" }}>
              <strong>{r.name}</strong> — {r.blurb}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          "flex-direction": "column",
          gap: "6px",
        }}
      >
        {OPERATIONS.map((op) => (
          <button
            type="button"
            onClick={() => apply(op)}
            aria-pressed={isActive(op)}
            style={{
              display: "flex",
              "align-items": "center",
              "justify-content": "space-between",
              padding: "8px 12px",
              border: "1px solid rgba(128, 128, 128, 0.35)",
              "border-radius": "6px",
              background: isActive(op)
                ? "rgba(74, 222, 128, 0.15)"
                : "transparent",
              color: "inherit",
              cursor: "pointer",
              font: "inherit",
              "font-size": "13px",
            }}
          >
            <span style={{ "font-weight": 600 }}>{op.label}</span>
            <code style={{ opacity: 0.7, "font-size": "12px" }}>
              {op.formula}
            </code>
          </button>
        ))}
      </div>
    </div>
  );
}
