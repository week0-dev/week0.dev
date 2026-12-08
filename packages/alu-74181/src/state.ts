import { createContext, createMemo, createSignal, useContext } from "solid-js";
import { simulate, type Inputs, type Outputs } from "./simulator";
import { simulateNetlist } from "./netlist-sim";
import type { Bit } from "./signals";

export type AluState = {
  readonly a: () => number;
  readonly b: () => number;
  readonly s: () => number;
  readonly m: () => Bit;
  readonly cn: () => Bit;
  readonly setA: (v: number) => void;
  readonly setB: (v: number) => void;
  readonly setS: (v: number) => void;
  readonly setM: (v: Bit) => void;
  readonly setCn: (v: Bit) => void;
  readonly inputs: () => Inputs;
  readonly result: () => Outputs;
  readonly netValues: () => Map<string, Bit>;
  /** Snap A/B/S/M/Cn to a preset so Simple / Advanced stay in sync. */
  readonly load: (preset: Partial<Inputs>) => void;
};

export function createAluState(initial?: Partial<Inputs>): AluState {
  const [a, setA] = createSignal(initial?.a ?? 1);
  const [b, setB] = createSignal(initial?.b ?? 2);
  const [s, setS] = createSignal(initial?.s ?? 0b1001);
  const [m, setM] = createSignal<Bit>(initial?.m ?? 0);
  const [cn, setCn] = createSignal<Bit>(initial?.cn ?? 1);

  const inputs = createMemo<Inputs>(() => ({
    a: a(),
    b: b(),
    s: s(),
    m: m(),
    cn: cn(),
  }));
  const result = createMemo(() => simulate(inputs()));
  const netValues = createMemo(() => simulateNetlist(inputs()));

  const load = (preset: Partial<Inputs>) => {
    if (preset.a !== undefined) setA(preset.a);
    if (preset.b !== undefined) setB(preset.b);
    if (preset.s !== undefined) setS(preset.s);
    if (preset.m !== undefined) setM(preset.m);
    if (preset.cn !== undefined) setCn(preset.cn);
  };

  return {
    a,
    b,
    s,
    m,
    cn,
    setA,
    setB,
    setS,
    setM,
    setCn,
    inputs,
    result,
    netValues,
    load,
  };
}

const AluStateContext = createContext<AluState>();

export const AluStateProvider = AluStateContext.Provider;

export function useAluState(): AluState {
  const ctx = useContext(AluStateContext);
  if (!ctx) throw new Error("useAluState: no AluStateProvider in scope");
  return ctx;
}
