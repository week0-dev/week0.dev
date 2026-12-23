// Reads the Wikimedia schematic.svg, identifies every wire path and every
// connection dot, groups them into electrical nets via shared-vertex
// connectivity, then seeds each labeled pin's net with its canonical signal
// name. Writes src/wires.json - a map from SVG element id to signal name.
//
// This is a build-time script. The component imports wires.json at module
// load and binds reactive fill/stroke to every element with a known net.
//
// Run with: pnpm -F alu-74181 build:wires

import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PIN_MAP } from "../src/pin-map.ts";
import type { SignalName } from "../src/signals.ts";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "alu:build-wire-map" });

const here = dirname(fileURLToPath(import.meta.url));
const svgPath = resolve(here, "../src/schematic.svg");
const outPath = resolve(here, "../src/wires.json");
const svg = readFileSync(svgPath, "utf8");

// --- SVG path "d" parser ---------------------------------------------------
// Returns every absolute vertex touched by the path. Supports M/m, L/l, H/h,
// V/v, Z/z, A/a (arc endpoint only, which is enough for connectivity).
interface Pt {
  x: number;
  y: number;
}
const TOKEN_RE = /([MmLlHhVvZzAaCcSsQqTt])|(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)/g;

function parsePath(d: string): Pt[] {
  const tokens: (string | number)[] = [];
  for (const m of d.matchAll(TOKEN_RE)) {
    if (m[1]) tokens.push(m[1]);
    else tokens.push(Number(m[2]));
  }
  const verts: Pt[] = [];
  let cx = 0,
    cy = 0,
    sx = 0,
    sy = 0;
  let i = 0;
  let cmd: string = "";

  const push = (x: number, y: number) => {
    cx = x;
    cy = y;
    verts.push({ x, y });
  };
  const read = (): number => tokens[i++] as number;
  const isNum = () => typeof tokens[i] === "number";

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
        const x = read();
        push(x, cy);
        break;
      }
      case "h": {
        const x = read();
        push(cx + x, cy);
        break;
      }
      case "V": {
        const y = read();
        push(cx, y);
        break;
      }
      case "v": {
        const y = read();
        push(cx, cy + y);
        break;
      }
      case "Z":
      case "z": {
        push(sx, sy);
        break;
      }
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
        if (isNum()) {
          i++;
        } else {
          break;
        }
    }
  }
  return verts;
}

// --- Extract <path> and <text> elements -----------------------------------
interface SvgPath {
  id: string;
  d: string;
  fill: string;
  isDot: boolean;
  verts: Pt[];
}
interface SvgText {
  id: string;
  x: number;
  y: number;
}

const PATH_RE = /<path\b([^>]*)\/>/g;
const ATTR_RE = /\b([\w:-]+)\s*=\s*"([^"]*)"/g;

function parseAttrs(blob: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const m of blob.matchAll(ATTR_RE)) o[m[1]] = m[2];
  return o;
}

const paths: SvgPath[] = [];
for (const m of svg.matchAll(PATH_RE)) {
  const a = parseAttrs(m[1]);
  if (!a.d || !a.id) continue;
  const style = a.style ?? "";
  // "Wire" heuristic: fill is "none" or absent, stroke is black, stroke-width small.
  const fillNone = /fill\s*:\s*none/.test(style);
  const dotShape = /a\s+0\.635,0\.635/.test(a.d); // connection dot drawn as 4 arcs
  const isDot = !fillNone && dotShape;
  const verts = parsePath(a.d);
  // For connection dots, augment with the bounding-box center so wires ending
  // at the dot's center *or* its edge both unify to the same net.
  if (isDot && verts.length >= 4) {
    const xs = verts.map((v) => v.x),
      ys = verts.map((v) => v.y);
    verts.push({
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    });
  }
  paths.push({
    id: a.id,
    d: a.d,
    fill: fillNone ? "none" : (style.match(/fill\s*:\s*([^;]+)/)?.[1] ?? ""),
    isDot,
    verts,
  });
}

const TEXT_RE = /<text\b([^>]*)>/g;
const texts: SvgText[] = [];
for (const m of svg.matchAll(TEXT_RE)) {
  const a = parseAttrs(m[1]);
  if (!a.id) continue;
  const x = Number(a.x),
    y = Number(a.y);
  if (Number.isNaN(x) || Number.isNaN(y)) continue;
  texts.push({ id: a.id, x, y });
}

// --- Union-find over vertex coordinates -----------------------------------
// Two vertices unify if their Euclidean distance ≤ UNIFY_RADIUS schematic
// units. 0.7 is just over the connection-dot radius (0.635) so wires meeting
// at a dot get unified reliably, but stays well under the schematic's 1.27-
// unit grid pitch so parallel rails don't merge.
const UNIFY_RADIUS = 1.3;
const key = (x: number, y: number) =>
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

// Union every vertex of every path. Wires and dots both participate - that's
// how a dot "glues" two meeting wires together. Gate-body paths (filled black
// shapes) are intentionally excluded so that signals don't propagate THROUGH
// gates - which is exactly what we want electrically.
const WIRE_OR_DOT = (p: SvgPath) => p.fill === "none" || p.isDot;

// Pass 1: unify all vertices within a single path (every path is one net).
for (const p of paths) {
  if (!WIRE_OR_DOT(p)) continue;
  const keys = p.verts.map((v) => key(v.x, v.y));
  for (let i = 1; i < keys.length; i++) union(keys[0], keys[i]);
}

// Pass 2: unify vertices from DIFFERENT paths that lie within UNIFY_RADIUS of
// each other. Uses a coarse spatial grid to keep this near-linear instead of
// O(N^2).
const allVerts: { x: number; y: number; k: string }[] = [];
for (const p of paths) {
  if (!WIRE_OR_DOT(p)) continue;
  for (const v of p.verts) allVerts.push({ x: v.x, y: v.y, k: key(v.x, v.y) });
}
const gridCell = UNIFY_RADIUS * 2;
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
      if (dx * dx + dy * dy <= UNIFY_RADIUS * UNIFY_RADIUS) union(a.k, b.k);
    }
  }
}

// Build net → member paths map
const netOf = (p: SvgPath): string => find(key(p.verts[0].x, p.verts[0].y));
const netMembers = new Map<string, string[]>();
for (const p of paths) {
  if (!WIRE_OR_DOT(p)) continue;
  if (p.verts.length === 0) continue;
  const n = netOf(p);
  const list = netMembers.get(n) ?? [];
  list.push(p.id);
  netMembers.set(n, list);
}

// --- Seed labeled pins ----------------------------------------------------
// For each pin's text label, locate the closest wire/dot vertex and treat its
// net as the pin's net. The "closest" is 2D Euclidean; cap at 10 schematic
// units so we don't glom unrelated nets onto a label with no nearby wire.
function findNearest(labelX: number, labelY: number): string | null {
  let best = Infinity;
  let bestKey: string | null = null;
  for (const p of paths) {
    if (!WIRE_OR_DOT(p)) continue;
    for (const v of p.verts) {
      const dx = v.x - labelX,
        dy = v.y - labelY;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) {
        best = d2;
        bestKey = key(v.x, v.y);
      }
    }
  }
  if (best > 100) return null; // > 10 units away
  return bestKey;
}

// Explicit pin → SVG wire id overrides. These IDs are the "pin stubs" visible
// at the chip edges in the Wikimedia drawing. Seeding by wire id is more
// reliable than searching by label coordinate, because labels sit a few units
// away from their wire and spatial-hash neighborhoods can catch the wrong one.
const PIN_WIRE_ID: Record<SignalName, string> = {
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
} as unknown as Record<SignalName, string>;

const netSignal = new Map<string, SignalName>();
const seededFromLabels: { signal: SignalName; net: string }[] = [];

// Step 1: seed from the known pin-stub IDs.
for (const [sig, pathId] of Object.entries(PIN_WIRE_ID) as [
  SignalName,
  string,
][]) {
  const p = paths.find((q) => q.id === pathId);
  if (!p || p.verts.length === 0) continue;
  const n = find(key(p.verts[0].x, p.verts[0].y));
  if (!netSignal.has(n)) {
    netSignal.set(n, sig);
    seededFromLabels.push({ signal: sig, net: n });
  }
}

// Step 2: fall back to nearest-vertex search for anything not in PIN_WIRE_ID.
const seededSigs = new Set<SignalName>(
  Object.keys(PIN_WIRE_ID) as SignalName[],
);
for (const t of texts) {
  const meta = PIN_MAP[t.id];
  if (!meta) continue;
  if (seededSigs.has(meta.signal)) continue;
  const k = findNearest(t.x, t.y);
  if (!k) continue;
  const n = find(k);
  if (!netSignal.has(n)) {
    netSignal.set(n, meta.signal);
    seededFromLabels.push({ signal: meta.signal, net: n });
  }
}

// --- Emit wires.json -------------------------------------------------------
const out: Record<string, SignalName> = {};
let coveredPaths = 0;
for (const p of paths) {
  if (!WIRE_OR_DOT(p) || p.verts.length === 0) continue;
  const n = netOf(p);
  const sig = netSignal.get(n);
  if (!sig) continue;
  out[p.id] = sig;
  coveredPaths++;
}

writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n", "utf8");

const totalWires = paths.filter(WIRE_OR_DOT).length;
log.info(
  `labeled pins:   ${seededFromLabels.length}/${Object.keys(PIN_MAP).length}`,
);
log.info(
  `total wires:    ${totalWires} (${paths.length - totalWires} gate-body paths excluded)`,
);
log.info(
  `labeled wires:  ${coveredPaths} (${((coveredPaths / totalWires) * 100).toFixed(1)}%)`,
);
log.info(`distinct nets:  ${new Set([...netMembers.keys()].map(find)).size}`);
log.info(`wrote:          ${outPath}`);
