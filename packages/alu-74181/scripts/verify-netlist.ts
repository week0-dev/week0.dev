// Load netlist.json, run topological simulation for all 16 384 inputs, and
// check chip-level outputs against the datasheet-oracle reference model.

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { referenceModel } from "../src/reference.ts";
import type { Bit } from "../src/signals.ts";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "alu:verify-netlist" });

const here = dirname(fileURLToPath(import.meta.url));
const netlist = JSON.parse(
  readFileSync(resolve(here, "../src/netlist.json"), "utf8"),
) as {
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
};

function evalGate(kind: string, inputs: Bit[]): Bit {
  if (kind === "not") return (1 - inputs[0]) as Bit;
  if (kind === "and") return (inputs.every((x) => x === 1) ? 1 : 0) as Bit;
  if (kind === "or") return (inputs.some((x) => x === 1) ? 1 : 0) as Bit;
  if (kind === "xor")
    return inputs.reduce((a, b) => (a ^ b) as Bit, 0 as Bit) as Bit;
  return 0;
}

function simulateNetlist(inputs: {
  a: number;
  b: number;
  s: number;
  m: Bit;
  cn: Bit;
}): {
  nets: Map<string, Bit>;
  converged: boolean;
} {
  const nets = new Map<string, Bit>();
  const bit = (v: number, i: number): Bit => ((v >> i) & 1) as Bit;
  for (let i = 0; i < 4; i++) {
    if (netlist.pinNets[`a${i}`])
      nets.set(netlist.pinNets[`a${i}`], bit(inputs.a, i));
    if (netlist.pinNets[`b${i}`])
      nets.set(netlist.pinNets[`b${i}`], bit(inputs.b, i));
    if (netlist.pinNets[`s${i}`])
      nets.set(netlist.pinNets[`s${i}`], bit(inputs.s, i));
  }
  if (netlist.pinNets.m) nets.set(netlist.pinNets.m, inputs.m);
  if (netlist.pinNets.cn) nets.set(netlist.pinNets.cn, inputs.cn);

  // Iterate until fixed point (handles arbitrary gate orderings, incl. cycles).
  let changed = true;
  let iters = 0;
  while (changed && iters < 50) {
    changed = false;
    iters++;
    for (const g of netlist.gates) {
      if (!g.output) continue;
      if (g.inputs.some((n) => n === null || !nets.has(n))) continue;
      const in_: Bit[] = g.inputs.map(
        (n, i) => (nets.get(n!)! ^ (g.invertInputs[i] ? 1 : 0)) as Bit,
      );
      let out = evalGate(g.kind, in_);
      if (g.invertOutput) out = (1 - out) as Bit;
      const prev = nets.get(g.output);
      if (prev !== out) {
        nets.set(g.output, out);
        changed = true;
      }
    }
  }
  return { nets, converged: !changed };
}

let ok = 0,
  mismatch = 0;
const sample: string[] = [];
for (let a = 0; a < 16; a++) {
  for (let b = 0; b < 16; b++) {
    for (let s = 0; s < 16; s++) {
      for (const mB of [0, 1] as Bit[]) {
        for (const cn of [0, 1] as Bit[]) {
          const { nets } = simulateNetlist({ a, b, s, m: mB, cn });
          const ref = referenceModel({ a, b, s, m: mB, cn });
          const readBit = (sig: string): Bit | undefined => {
            const net = netlist.pinNets[sig];
            return net ? nets.get(net) : undefined;
          };
          const f = [
            readBit("f0"),
            readBit("f1"),
            readBit("f2"),
            readBit("f3"),
          ];
          const fVal =
            (f[0] ?? 0) |
            ((f[1] ?? 0) << 1) |
            ((f[2] ?? 0) << 2) |
            ((f[3] ?? 0) << 3);
          if (fVal === ref.f) ok++;
          else {
            mismatch++;
            if (sample.length < 5) {
              sample.push(
                `a=${a} b=${b} s=${s.toString(2).padStart(4, "0")} m=${mB} cn=${cn}: netlist F=${fVal} ref F=${ref.f}  f-bits=[${f.join(",")}]`,
              );
            }
          }
        }
      }
    }
  }
}
log.info(`matched:    ${ok}/${ok + mismatch}`);
log.info(`mismatched: ${mismatch}`);
if (sample.length) for (const s of sample) log.info(`  ${s}`);
