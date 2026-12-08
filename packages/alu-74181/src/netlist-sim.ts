// Runtime wire-level simulator that loads netlist.json (produced offline by
// scripts/build-netlist.ts) and computes the live value of every SVG net for
// a given set of chip-level inputs.

import netlistJson from "./netlist.json";
import type { Bit } from "./signals";
import type { Inputs } from "./simulator";

export interface Netlist {
  pathToNet: Record<string, string>;
  pinNets: Record<string, string>;
  gates: Array<{
    id: string;
    kind: "and" | "or" | "xor" | "not";
    invertInputs: boolean[];
    invertOutput: boolean;
    inputs: (string | null)[];
    output: string | null;
  }>;
}

const NETLIST: Netlist = netlistJson as Netlist;

const evalGate = (kind: string, inputs: Bit[]): Bit => {
  if (kind === "not") return (1 - inputs[0]) as Bit;
  if (kind === "and") return (inputs.every((x) => x === 1) ? 1 : 0) as Bit;
  if (kind === "or") return (inputs.some((x) => x === 1) ? 1 : 0) as Bit;
  if (kind === "xor")
    return inputs.reduce((a, b) => (a ^ b) as Bit, 0 as Bit) as Bit;
  return 0;
};

const bit = (v: number, i: number): Bit => ((v >> i) & 1) as Bit;

/**
 * Compute the logic value of every net in the schematic for the given inputs.
 * Iterates to a fixed point (handles arbitrary gate orderings within the
 * limits of the datasheet's acyclic gate graph).
 *
 * Returns `nets` — a Map keyed by the netlist's net-id; wires whose net isn't
 * resolvable (orphan inputs, floating segments) are simply absent, and the
 * component paints those with the "low" colour.
 */
export function simulateNetlist(inputs: Inputs): Map<string, Bit> {
  const nets = new Map<string, Bit>();
  // Seed chip-level pins.
  for (let i = 0; i < 4; i++) {
    const a = NETLIST.pinNets[`a${i}`];
    const b = NETLIST.pinNets[`b${i}`];
    const s = NETLIST.pinNets[`s${i}`];
    if (a) nets.set(a, bit(inputs.a, i));
    if (b) nets.set(b, bit(inputs.b, i));
    if (s) nets.set(s, bit(inputs.s, i));
  }
  if (NETLIST.pinNets.m) nets.set(NETLIST.pinNets.m, inputs.m);
  if (NETLIST.pinNets.cn) nets.set(NETLIST.pinNets.cn, inputs.cn);

  // Topological fixed-point. 50 iters is well above the chip's gate depth
  // (worst case ~15 levels through the CLA + sum stages).
  let changed = true;
  let iters = 0;
  while (changed && iters < 50) {
    changed = false;
    iters++;
    for (const g of NETLIST.gates) {
      if (!g.output) continue;
      const vals: Bit[] = [];
      let ready = true;
      for (let i = 0; i < g.inputs.length; i++) {
        const n = g.inputs[i];
        if (!n || !nets.has(n)) {
          ready = false;
          break;
        }
        vals.push(((nets.get(n)! ^ (g.invertInputs[i] ? 1 : 0)) & 1) as Bit);
      }
      if (!ready) continue;
      let out = evalGate(g.kind, vals);
      if (g.invertOutput) out = (1 - out) as Bit;
      const prev = nets.get(g.output);
      if (prev !== out) {
        nets.set(g.output, out);
        changed = true;
      }
    }
  }
  return nets;
}

/** Lookup: SVG path id → its net value (0, 1, or undefined if unresolved). */
export function pathValue(
  nets: Map<string, Bit>,
  pathId: string,
): Bit | undefined {
  const net = NETLIST.pathToNet[pathId];
  return net ? nets.get(net) : undefined;
}

/** Enumerate all path ids that have a known net. */
export function wirePathIds(): string[] {
  return Object.keys(NETLIST.pathToNet);
}

export function netForPath(pathId: string): string | undefined {
  return NETLIST.pathToNet[pathId];
}

/** Expose the extracted gate list so the UI can colour gate bodies by output value. */
export function listGates(): Netlist["gates"] {
  return NETLIST.gates;
}
