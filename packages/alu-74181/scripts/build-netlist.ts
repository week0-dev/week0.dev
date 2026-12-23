// Build a gate-level netlist from the Wikimedia 74181 schematic.
//
// Approach:
//   1. Parse every <path> in schematic.svg.
//   2. Classify as wire / dot / gate body / inverter triangle / bubble /
//      xor-arc (based on fill + path signature).
//   3. For each gate body, compute its origin + terminal positions.
//        AND body (rect92826-*):  flat top + curved bottom → inputs on top
//        OR  body (rect92909-*):  curved top + pointed bottom → inputs on top
//        triangle (path92788-*):  inverter - input at base, output at apex
//        xor-arc (path92808-2/7/10/0/25): extra arc on the LEFT of an OR body
//                 at the input side (i.e. the body is XOR, not OR)
//   4. Detect inverter bubbles (small circles) near each gate's output. If a
//      bubble sits within ~1.5 units of the output terminal, flip the gate to
//      its inverted variant (NAND/NOR/XNOR). Likewise bubbles on inputs invert
//      those inputs.
//   5. Match each terminal to the nearest wire-vertex net (union-find reused
//      from the earlier connectivity pass).
//   6. Topologically sort gates by net dependency; in each pass evaluate any
//      gate whose input nets are already resolved.
//   7. Emit netlist.json: { pathIdToNetId, gates, inputNets, outputNets }.
//
// At runtime the component replays the gate order on live input values and
// paints every wire by its net's value.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "alu:build-netlist" });

const here = dirname(fileURLToPath(import.meta.url));
const svg = readFileSync(resolve(here, "../src/schematic.svg"), "utf8");
const outPath = resolve(here, "../src/netlist.json");

// --------------------------------------------------------------------------
// 1. Parse <path> elements - streaming walk so we can keep a stack of active
//    group transforms. Many gates live inside nested <g transform="translate(
//    dx,dy)"> wrappers; without accounting for these the computed positions
//    land far from any wire.
// --------------------------------------------------------------------------
const ATTR_RE = /\b([\w:-]+)\s*=\s*"([^"]*)"/gs;

interface Pt {
  x: number;
  y: number;
}
interface SvgPath {
  id: string;
  d: string;
  style: string;
  verts: Pt[];
  origin: Pt;
  tx: number;
  ty: number;
}
const paths: SvgPath[] = [];

function parseTranslate(t: string): { x: number; y: number } {
  const m = /translate\(\s*(-?[\d.eE+-]+)\s*[, ]\s*(-?[\d.eE+-]+)\s*\)/.exec(t);
  if (!m) return { x: 0, y: 0 };
  return { x: Number(m[1]), y: Number(m[2]) };
}

const TOKEN_RE = /([MmLlHhVvZzAaCcSsQqTt])|(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)/g;
function parsePath(d: string): Pt[] {
  const tokens: (string | number)[] = [];
  for (const m of d.matchAll(TOKEN_RE)) tokens.push(m[1] ?? Number(m[2]));
  const verts: Pt[] = [];
  let cx = 0,
    cy = 0,
    sx = 0,
    sy = 0,
    i = 0,
    cmd = "";
  const push = (x: number, y: number) => {
    cx = x;
    cy = y;
    verts.push({ x, y });
  };
  const read = (): number => tokens[i++] as number;

  while (i < tokens.length) {
    if (typeof tokens[i] === "string") {
      cmd = tokens[i] as string;
      i++;
    }
    switch (cmd) {
      case "M": {
        const x = read();
        const y = read();
        push(x, y);
        sx = cx;
        sy = cy;
        cmd = "L";
        break;
      }
      case "m": {
        const x = read();
        const y = read();
        push(cx + x, cy + y);
        sx = cx;
        sy = cy;
        cmd = "l";
        break;
      }
      case "L": {
        const x = read();
        const y = read();
        push(x, y);
        break;
      }
      case "l": {
        const x = read();
        const y = read();
        push(cx + x, cy + y);
        break;
      }
      case "H": {
        push(read(), cy);
        break;
      }
      case "h": {
        push(cx + read(), cy);
        break;
      }
      case "V": {
        push(cx, read());
        break;
      }
      case "v": {
        push(cx, cy + read());
        break;
      }
      case "Z":
      case "z":
        push(sx, sy);
        break;
      case "A": {
        read();
        read();
        read();
        read();
        read();
        const x = read();
        const y = read();
        push(x, y);
        break;
      }
      case "a": {
        read();
        read();
        read();
        read();
        read();
        const x = read();
        const y = read();
        push(cx + x, cy + y);
        break;
      }
      case "C": {
        read();
        read();
        read();
        read();
        const x = read();
        const y = read();
        push(x, y);
        break;
      }
      case "c": {
        read();
        read();
        read();
        read();
        const x = read();
        const y = read();
        push(cx + x, cy + y);
        break;
      }
      case "S":
      case "Q": {
        read();
        read();
        const x = read();
        const y = read();
        push(x, y);
        break;
      }
      case "s":
      case "q": {
        read();
        read();
        const x = read();
        const y = read();
        push(cx + x, cy + y);
        break;
      }
      case "T": {
        const x = read();
        const y = read();
        push(x, y);
        break;
      }
      case "t": {
        const x = read();
        const y = read();
        push(cx + x, cy + y);
        break;
      }
      default:
        if (typeof tokens[i] === "number") i++;
        else break;
    }
  }
  return verts;
}

// Walk SVG tokens, tracking a stack of (tx, ty) translations.
const TOK_RE = /<\s*(\/?)(path|g|svg)\b([^>]*?)(\/?)\s*>/gs;
const stack: Array<{ tx: number; ty: number }> = [{ tx: 0, ty: 0 }];
for (const m of svg.matchAll(TOK_RE)) {
  const isClose = m[1] === "/";
  const tag = m[2];
  const inner = m[3];
  const selfClose = m[4] === "/";
  const attrs: Record<string, string> = {};
  for (const a of inner.matchAll(ATTR_RE)) attrs[a[1]] = a[2];
  const top = stack[stack.length - 1];

  if (tag === "g") {
    if (isClose) {
      stack.pop();
      continue;
    }
    const t = attrs.transform
      ? parseTranslate(attrs.transform)
      : { x: 0, y: 0 };
    stack.push({ tx: top.tx + t.x, ty: top.ty + t.y });
    if (selfClose) stack.pop();
    continue;
  }

  if (tag === "path") {
    if (!attrs.id || !attrs.d) continue;
    const self = attrs.transform
      ? parseTranslate(attrs.transform)
      : { x: 0, y: 0 };
    const tx = top.tx + self.x;
    const ty = top.ty + self.y;
    const verts = parsePath(attrs.d).map((v) => ({ x: v.x + tx, y: v.y + ty }));
    if (verts.length === 0) continue;
    paths.push({
      id: attrs.id,
      d: attrs.d,
      style: attrs.style ?? "",
      verts,
      origin: verts[0],
      tx,
      ty,
    });
    continue;
  }
}

// --------------------------------------------------------------------------
// 2. Classify paths
// --------------------------------------------------------------------------
type Kind =
  | "wire"
  | "dot"
  | "andBody"
  | "orBody"
  | "xorArc"
  | "triangle"
  | "bubble"
  | "other";
function classify(p: SvgPath): Kind {
  const s = p.style,
    d = p.d;
  // AND bodies always end with the same cubic-bezier D-curve regardless of
  // whether the top edge is drawn as a lowercase `h 7.62` (relative) or an
  // uppercase `H <abs>` (absolute). Match the curve's opening signature,
  // which is distinctive enough and tolerant of drafting-precision noise.
  const isAndShape =
    /v\s+5\.08\d*\s+c\s+0,2\.54[\d.]*\s+-1\.90[45]\d*\s*,\s*3\.81/.test(d);
  const isOrShape =
    /c\s+1\.27[\d.]*\s*,\s*2\.54[\d.]*\s+6\.35[\d.]*\s*,\s*2\.54[\d.]*\s+7\.62[\d.]*\s*,\s*0\s+v\s+3\.81/.test(
      d,
    );
  // Triangle inverter: three points + close-with-h. Two flavours exist in
  // this SVG - small-relative-coord ("m X,Y A,B A,B h N z") and large-absolute-
  // coord ("M X,Y A,B A,B h N z"). Both resolve to a triangle; we accept
  // either case.
  const isTriangle =
    /^\s*[mM]\s+-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?(?:e[+-]?\d+)?,-?\d+(?:\.\d+)?(?:e[+-]?\d+)?\s+-?\d+(?:\.\d+)?(?:e[+-]?\d+)?,-?\d+(?:\.\d+)?(?:e[+-]?\d+)?\s+h\s+/.test(
      d,
    );
  // XOR gates have an EXTRA input-side arc, drawn as either an elliptical
  // arc (first pattern) or a cubic bezier that mimics the OR's top curve
  // (second pattern). Both sit ~1.27 units above the OR body's top edge.
  const isXorArc =
    /A\s+0\.63499999,0\.63499999/.test(d) ||
    (/^\s*[Mm]\s+-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?\s+c\s+1\.27[\d.]*,\s*2\.5[34]\d*/.test(
      d,
    ) &&
      !/fill\s*:\s*#ffffff/.test(s));
  // Dot shape: a 0.635,0.635 arcs (any precision variation like 0.6349999)
  // with a black fill. A few also use A (absolute) commands for the same arc.
  const isDot =
    (/a\s+0\.63[45]\d*,\s*0\.63[45]\d*/.test(d) ||
      /A\s+0\.635,0\.635/.test(d)) &&
    /fill\s*:\s*#000/.test(s);
  const isBubble = /c\s+0,0\.350[67]\d*\s+/.test(d);

  if (isDot) return "dot";
  if (/fill\s*:\s*#ffffff/.test(s)) {
    if (isAndShape) return "andBody";
    if (isOrShape) return "orBody";
  }
  if (isXorArc) return "xorArc";
  if (isTriangle) return "triangle";
  if (isBubble) return "bubble";
  if (/fill\s*:\s*none/.test(s)) return "wire";
  return "other";
}

const classified = paths.map((p) => ({ ...p, kind: classify(p) }));
const counts: Record<Kind, number> = {
  wire: 0,
  dot: 0,
  andBody: 0,
  orBody: 0,
  xorArc: 0,
  triangle: 0,
  bubble: 0,
  other: 0,
};
for (const p of classified) counts[p.kind]++;
log.info("classification:", counts);

// --------------------------------------------------------------------------
// 3. Gate terminal positions
// --------------------------------------------------------------------------
//
// All of these gates are drawn vertically - inputs on TOP, output on BOTTOM.
// Shape dimensions (from path analysis):
//   AND body:  width 7.62, body-height 8.89 (5.08 flat + 3.81 curve)
//   OR body:   width 7.62, body-height 8.89 (curved top dips 2.54 down)
//   Triangle:  width 3.81, height 6.35 (base at origin, apex 6.35 below)
//
// Terminal offsets from origin (top-left of bounding box). Inputs are on the
// top edge, horizontally symmetric about the centerline; output is at the
// bottom apex.
interface Terminal {
  x: number;
  y: number;
}
interface Gate {
  id: string;
  kind: "and" | "or" | "xor" | "not";
  origin: Pt;
  inputs: Terminal[];
  output: Terminal;
  invertInputs: boolean[]; // per-input bubble detection
  invertOutput: boolean; // output-bubble → NAND/NOR
}

// For gates whose body is preceded by one or more input-stub excursions in
// the SVG `d` (the `path92846-*` AOI shapes do `h 2.54 m -X,0 h 2.54 ...`
// before the main `h 7.62 v 5.08 c ...` body), the first parsed vertex is
// the stub tip - not the body's top-left corner. Walk the parsed vertices
// looking for a y that repeats across many points (top edge) plus a width
// of exactly 7.62 to the right; that bracket is the body.
function bodyTopLeft(p: (typeof classified)[number]): Pt {
  const first = p.origin;
  // Find the top-edge y (minimum y of any vertex).
  const minY = Math.min(...p.verts.map((v) => v.y));
  // Candidates on the top edge
  const top = p.verts.filter((v) => Math.abs(v.y - minY) < 0.5).map((v) => v.x);
  top.sort((a, b) => a - b);
  // Scan for a pair that's exactly 7.62 apart (the body width).
  for (let i = 0; i < top.length; i++) {
    for (let j = i + 1; j < top.length; j++) {
      if (Math.abs(top[j] - top[i] - 7.62) < 0.1) {
        return { x: top[i], y: minY };
      }
    }
  }
  return { x: first.x, y: first.y };
}

function makeGateFromBody(
  p: (typeof classified)[number],
  wireVerts: VEntry[],
  isXor: boolean,
): Gate | null {
  if (p.kind === "andBody" || p.kind === "orBody") {
    const origin = p.kind === "andBody" ? bodyTopLeft(p) : p.origin;
    const { x, y } = origin;
    const kind: "and" | "or" | "xor" =
      p.kind === "andBody" ? "and" : isXor ? "xor" : "or";
    // AND gates have a flat top (inputs at y=origin.y). OR has a concave
    // top that dips to y+2.54. XOR has an extra arc 1.27 units ABOVE the
    // OR body, so inputs enter at y=origin.y-1.27.
    const inYNominal =
      kind === "and" ? y : kind === "xor" ? y - 1.27 : y + 2.54;
    const yLo = kind === "xor" ? y - 3 : y - 1.0;
    const yHi = kind === "and" ? y + 1.5 : kind === "xor" ? y + 1 : y + 3.5;
    const candidateXs: number[] = [];
    for (const v of wireVerts) {
      if (v.y < yLo || v.y > yHi) continue;
      if (v.x < x - 0.5 || v.x > x + 7.62 + 0.5) continue;
      candidateXs.push(v.x);
    }
    // Cluster close-by candidates (within 0.5 units).
    candidateXs.sort((a, b) => a - b);
    const clustered: number[] = [];
    for (const xv of candidateXs) {
      if (
        clustered.length &&
        Math.abs(clustered[clustered.length - 1] - xv) < 0.6
      )
        continue;
      clustered.push(xv);
    }
    const inputs: Terminal[] =
      clustered.length > 0
        ? clustered.map((xv) => ({ x: xv, y: inYNominal }))
        : [
            { x: x + 1.905, y: inYNominal },
            { x: x + 5.715, y: inYNominal },
          ];
    const output: Terminal = { x: x + 3.81, y: y + 8.89 };
    return {
      id: p.id,
      kind,
      origin: { x, y },
      inputs,
      output,
      invertInputs: inputs.map(() => false),
      invertOutput: false,
    };
  }
  if (p.kind === "triangle") {
    const xs = p.verts.map((v) => v.x),
      ys = p.verts.map((v) => v.y);
    const minX = Math.min(...xs),
      maxX = Math.max(...xs);
    const minY = Math.min(...ys),
      maxY = Math.max(...ys);
    const inputs: Terminal[] = [{ x: (minX + maxX) / 2, y: minY }];
    const output: Terminal = { x: (minX + maxX) / 2, y: maxY };
    // Triangle shape alone is a BUFFER in standard schematic convention -
    // the bubble (if drawn) is what makes it an inverter. The Wikimedia
    // 74181 draws these triangles WITHOUT separate bubbles, so we treat the
    // triangle itself as the inverter (kind="not" already inverts in
    // evalGate, so invertOutput stays false - otherwise we'd double-invert
    // into a buffer).
    return {
      id: p.id,
      kind: "not",
      origin: { x: minX, y: minY },
      inputs,
      output,
      invertInputs: [false],
      invertOutput: false,
    };
  }
  return null;
}

// Collect wire vertex list upfront so gate-input discovery can cluster
// nearby wire endpoints. (Defined fully below but we only need x/y here.)
const wireVertsForGates: VEntry[] = [];
for (const p of classified) {
  if (p.kind !== "wire") continue;
  for (const v of p.verts) wireVertsForGates.push({ x: v.x, y: v.y, k: "" });
}

// Pre-compute which OR bodies have an XOR arc nearby → they are XOR gates,
// not plain OR. This matters for terminal placement (XOR inputs enter at
// the extra arc, which sits ~1.27 above the OR body top).
const xorArcs = classified.filter((p) => p.kind === "xorArc");
const xorBodyIds = new Set<string>();
for (const arc of xorArcs) {
  const ax = arc.origin.x,
    ay = arc.origin.y;
  let bestId: string | null = null,
    bestD = Infinity;
  for (const p of classified) {
    if (p.kind !== "orBody") continue;
    // The extra arc sits ~1.27 units above the OR body's top edge, horizontally
    // centred on the gate. Compare to the body's top-left corner shifted to
    // the centre of the expected arc position.
    const cx = p.origin.x,
      cy = p.origin.y - 1.27;
    const dx = cx - ax,
      dy = cy - ay;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      bestId = p.id;
    }
  }
  if (bestId && bestD < 9) xorBodyIds.add(bestId); // within 3 units
}

const gates: Gate[] = [];
for (const p of classified) {
  const g = makeGateFromBody(p, wireVertsForGates, xorBodyIds.has(p.id));
  if (g) gates.push(g);
}

// Attach bubbles. A bubble is a small circle (radius ~0.635). Its center is
// near a gate's output (→ inversion) or input (→ input-side inversion).
const bubbles = classified.filter((p) => p.kind === "bubble");
function bubbleCenter(b: (typeof classified)[number]): Pt {
  const xs = b.verts.map((v) => v.x),
    ys = b.verts.map((v) => v.y);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
}
for (const b of bubbles) {
  const c = bubbleCenter(b);
  // Prefer gate-output proximity (bubble sits just below gate body apex).
  let bestGate: Gate | null = null;
  let bestKind: "output" | "input" = "output";
  let bestIdx = -1;
  let bestD = Infinity;
  for (const g of gates) {
    const dxo = c.x - g.output.x,
      dyo = c.y - g.output.y;
    const d2o = dxo * dxo + dyo * dyo;
    if (d2o < bestD) {
      bestD = d2o;
      bestGate = g;
      bestKind = "output";
      bestIdx = -1;
    }
    for (let i = 0; i < g.inputs.length; i++) {
      const dxi = c.x - g.inputs[i].x,
        dyi = c.y - g.inputs[i].y;
      const d2i = dxi * dxi + dyi * dyi;
      if (d2i < bestD) {
        bestD = d2i;
        bestGate = g;
        bestKind = "input";
        bestIdx = i;
      }
    }
  }
  if (bestGate && bestD < 9) {
    // within 3 units
    if (bestKind === "output") bestGate.invertOutput = true;
    else bestGate.invertInputs[bestIdx] = true;
  }
}

const kindCounts = gates.reduce<Record<string, number>>((acc, g) => {
  const name = `${g.invertOutput ? "n" : ""}${g.kind}${g.invertInputs.some((x) => x) ? "*" : ""}`;
  acc[name] = (acc[name] ?? 0) + 1;
  return acc;
}, {});
log.info("gates:", kindCounts, `total ${gates.length}`);

// --------------------------------------------------------------------------
// 4. Net connectivity (same algorithm as build-wire-map.ts)
// --------------------------------------------------------------------------
const UNIFY_RADIUS = 1.0;
const vkey = (x: number, y: number) =>
  `${Math.round(x * 100)},${Math.round(y * 100)}`;
const parent = new Map<string, string>();
function find(k: string): string {
  let p = parent.get(k);
  if (p === undefined) {
    parent.set(k, k);
    return k;
  }
  while (p !== k) {
    const pp = parent.get(p) ?? p;
    parent.set(k, pp);
    k = p;
    p = pp;
  }
  return k;
}
function union(a: string, b: string) {
  const ra = find(a),
    rb = find(b);
  if (ra !== rb) parent.set(ra, rb);
}

// Collect wire vertices and dot centers.
interface VEntry {
  x: number;
  y: number;
  k: string;
}
const wireEntries: VEntry[] = [];
for (const p of classified) {
  if (p.kind !== "wire" && p.kind !== "dot") continue;
  if (p.kind === "dot") {
    const xs = p.verts.map((v) => v.x),
      ys = p.verts.map((v) => v.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const k = vkey(cx, cy);
    wireEntries.push({ x: cx, y: cy, k });
    // Also include each arc vertex - wires may terminate there.
    for (const v of p.verts)
      wireEntries.push({ x: v.x, y: v.y, k: vkey(v.x, v.y) });
    // Union all of this dot's points so a dot is a single node.
    const kk = vkey(cx, cy);
    for (const v of p.verts) union(kk, vkey(v.x, v.y));
  } else {
    for (const v of p.verts)
      wireEntries.push({ x: v.x, y: v.y, k: vkey(v.x, v.y) });
  }
}
// Within-path unification
for (const p of classified) {
  if (p.kind !== "wire") continue;
  const ks = p.verts.map((v) => vkey(v.x, v.y));
  for (let i = 1; i < ks.length; i++) union(ks[0], ks[i]);
}

// Unify wires via DOTS (electrical junctions). Any wire vertex within the
// dot's radius belongs to that dot's net. Wires that merely pass near one
// another without a connecting dot stay on separate nets - standard
// schematic convention.
//
// Both arc-dots (classified as "dot") AND bezier-circle shapes (classified
// as "bubble") act as junctions: they have the same visual role when sitting
// on a wire. Bubbles get a second chance to become inverter markers via
// gate-proximity detection below, but connectivity-wise they're junctions.
const DOT_RADIUS = 0.9;
// Distance from point (px,py) to line segment (ax,ay)-(bx,by). Standard
// projection + clamp.
function segDist2(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax,
    dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ex = px - ax,
      ey = py - ay;
    return ex * ex + ey * ey;
  }
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + t * dx,
    qy = ay + t * dy;
  const ex = px - qx,
    ey = py - qy;
  return ex * ex + ey * ey;
}
for (const d of classified) {
  if (d.kind !== "dot" && d.kind !== "bubble") continue;
  const xs = d.verts.map((v) => v.x),
    ys = d.verts.map((v) => v.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const dotKey = vkey(cx, cy);
  for (const v of d.verts) union(dotKey, vkey(v.x, v.y));
  const r2 = DOT_RADIUS * DOT_RADIUS;
  for (const p of classified) {
    if (p.kind !== "wire") continue;
    // Check every consecutive segment of the wire for proximity to the dot.
    for (let i = 0; i < p.verts.length - 1; i++) {
      const a = p.verts[i],
        b = p.verts[i + 1];
      if (segDist2(cx, cy, a.x, a.y, b.x, b.y) <= r2) {
        union(dotKey, vkey(a.x, a.y));
        union(dotKey, vkey(b.x, b.y));
      }
    }
    // Also catch isolated-vertex wires (single-point paths, rare).
    if (p.verts.length === 1) {
      const dx = p.verts[0].x - cx,
        dy = p.verts[0].y - cy;
      if (dx * dx + dy * dy <= r2)
        union(dotKey, vkey(p.verts[0].x, p.verts[0].y));
    }
  }
}

// Unify wire endpoints that share an EXACT coordinate (one wire terminates
// precisely where another begins - common for T-junctions without a drawn
// dot on the schematic's drafting grid).
const EXACT_RADIUS = 0.3;
const allVerts: VEntry[] = [];
for (const p of classified) {
  if (p.kind !== "wire") continue;
  for (const v of p.verts) allVerts.push({ x: v.x, y: v.y, k: vkey(v.x, v.y) });
}
const gridCell = EXACT_RADIUS * 2;
const grid = new Map<string, number[]>();
for (let i = 0; i < allVerts.length; i++) {
  const v = allVerts[i];
  const gx = Math.floor(v.x / gridCell),
    gy = Math.floor(v.y / gridCell);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const gk = `${gx + dx},${gy + dy}`;
      if (!grid.has(gk)) grid.set(gk, []);
      grid.get(gk)!.push(i);
    }
  }
}
const seen = new Set<string>();
for (const bucket of grid.values()) {
  for (let i = 0; i < bucket.length; i++) {
    for (let j = i + 1; j < bucket.length; j++) {
      const a = allVerts[bucket[i]],
        b = allVerts[bucket[j]];
      const pk =
        bucket[i] < bucket[j]
          ? `${bucket[i]}-${bucket[j]}`
          : `${bucket[j]}-${bucket[i]}`;
      if (seen.has(pk)) continue;
      seen.add(pk);
      const dx = a.x - b.x,
        dy = a.y - b.y;
      if (dx * dx + dy * dy <= EXACT_RADIUS * EXACT_RADIUS) union(a.k, b.k);
    }
  }
}

// Bridge chip-boundary gaps: every pin stub lives at y≈4.83 (top) or y≈195.07
// (bottom) but the matching internal wire starts past the chip body outline.
// SVG has no edge connecting them, so union each pin-stub endpoint with the
// nearest interior wire vertex in a cone below (above) the stub. Same for
// side-entry S pins.
const PIN_STUB_IDS = new Set([
  "path96778-4",
  "path96778-0",
  "path96778-9",
  "path96778-36",
  "path96778-3",
  "path96778",
  "path96778-8",
  "path96778-5",
  "path96778-1",
  "path96778-2",
  "path96778-97",
  "path96778-38",
  "path96778-09",
  "path96778-23",
]);
for (const p of classified) {
  if (!PIN_STUB_IDS.has(p.id)) continue;
  for (const v of p.verts) {
    // Search for the nearest OTHER wire vertex within 12 units, biased
    // toward the direction perpendicular to the pin (vertical for top/bottom
    // pins, horizontal for side pins).
    let bestD = Infinity,
      bestK: string | null = null;
    for (const q of classified) {
      if (q.id === p.id || q.kind !== "wire") continue;
      for (const w of q.verts) {
        const dx = w.x - v.x,
          dy = w.y - v.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD) {
          bestD = d2;
          bestK = vkey(w.x, w.y);
        }
      }
    }
    if (bestK && bestD < 144) union(vkey(v.x, v.y), bestK);
  }
}

// Before gates are hooked, unify any wire vertices that fall within TERMINAL_RADIUS
// of each other AT a gate-terminal position. A gate's output and the downstream
// gate's input terminal naturally live at the same drafting-grid point, so this
// collapses spurious splits.
const TERMINAL_RADIUS = 1.5;
const unifyAtTerminal = (tx: number, ty: number) => {
  const r2 = TERMINAL_RADIUS * TERMINAL_RADIUS;
  const near: string[] = [];
  for (const v of wireEntries) {
    const dx = v.x - tx,
      dy = v.y - ty;
    if (dx * dx + dy * dy <= r2) near.push(v.k);
  }
  for (let i = 1; i < near.length; i++) union(near[0], near[i]);
};
for (const g of gates) {
  unifyAtTerminal(g.output.x, g.output.y);
  for (const t of g.inputs) unifyAtTerminal(t.x, t.y);
}

function netOfPoint(
  x: number,
  y: number,
  maxDist = TERMINAL_RADIUS,
): string | null {
  let best: string | null = null;
  let bestD = maxDist * maxDist;
  for (const v of wireEntries) {
    const dx = v.x - x,
      dy = v.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      best = find(v.k);
    }
  }
  return best;
}

// --------------------------------------------------------------------------
// 5. Hook each gate up to nets via terminal proximity
// --------------------------------------------------------------------------
interface GateHook extends Gate {
  inputNets: (string | null)[];
  outputNet: string | null;
}

const hooked: GateHook[] = gates.map((g) => ({
  ...g,
  inputNets: g.inputs.map((t) => netOfPoint(t.x, t.y)),
  outputNet: netOfPoint(g.output.x, g.output.y),
}));

const unhookedIn = hooked.filter((g) =>
  g.inputNets.some((n) => n === null),
).length;
const unhookedOut = hooked.filter((g) => g.outputNet === null).length;
log.info(
  `gates missing an input net: ${unhookedIn}, missing output net: ${unhookedOut}`,
);

// --------------------------------------------------------------------------
// 6. Map each wire/dot path id → net id
// --------------------------------------------------------------------------
const pathToNet: Record<string, string> = {};
for (const p of classified) {
  if (p.kind !== "wire" && p.kind !== "dot") continue;
  if (p.verts.length === 0) continue;
  pathToNet[p.id] = find(vkey(p.verts[0].x, p.verts[0].y));
}

// --------------------------------------------------------------------------
// 7. Identify chip-level input nets by their pin-stub ids (same table used by
// build-wire-map.ts) so the runtime simulator knows where to inject inputs.
// --------------------------------------------------------------------------
const PIN_STUB_ID: Record<string, string> = {
  a0: "path96778-8",
  b0: "path96778-5",
  a1: "path96778-1",
  b1: "path96778-2",
  a2: "path96778-97",
  b2: "path96778-38",
  a3: "path96778-09",
  b3: "path96778-23",
  f0: "path96778-4",
  f1: "path96778-0",
  f2: "path96778-9",
  f3: "path96778-36",
  pOut: "path96778-3",
  gOut: "path96778",
};

const inputNets: Record<string, string> = {};
for (const [sig, pid] of Object.entries(PIN_STUB_ID)) {
  const n = pathToNet[pid];
  if (n) inputNets[sig] = n;
}
// For pins without a stub (S0-S3, M, Cn, Cout, A=B), fall back to nearest
// vertex to the label text position (coords lifted from schematic.svg).
const TEXT_PIN: Record<string, { x: number; y: number }> = {
  cn: { x: 1.06, y: 8.96 },
  m: { x: 10.57, y: 8.89 },
  s0: { x: 260.82, y: 31.41 },
  s1: { x: 264.9, y: 35.25 },
  s2: { x: 268.9, y: 39.06 },
  s3: { x: 272.86, y: 42.84 },
  aeqb: { x: 65.82, y: 199.32 },
  cout: { x: 209.47, y: 199.39 },
};
for (const [sig, { x, y }] of Object.entries(TEXT_PIN)) {
  if (inputNets[sig]) continue;
  const n = netOfPoint(x, y, 10);
  if (n) inputNets[sig] = n;
}

// --------------------------------------------------------------------------
// 8. Emit netlist.json
// --------------------------------------------------------------------------
const compact = {
  pathToNet,
  pinNets: inputNets,
  gates: hooked.map((g) => ({
    id: g.id,
    kind: g.kind,
    invertInputs: g.invertInputs,
    invertOutput: g.invertOutput,
    inputs: g.inputNets,
    output: g.outputNet,
    origin: g.origin,
    outputPos: g.output,
  })),
};
writeFileSync(outPath, JSON.stringify(compact, null, 2) + "\n", "utf8");
log.info(`wrote ${outPath}`);
log.info(`  paths mapped: ${Object.keys(pathToNet).length}`);
log.info(`  distinct nets: ${new Set(Object.values(pathToNet)).size}`);
log.info(`  gates: ${compact.gates.length}`);
