// Scans schematic.svg for every <path> element, classifies it as wire / dot /
// gate body, and groups gate bodies by shape signature. Prints a report so we
// can design the gate-type classifier.

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { logger } from "@week0/logging";

const log = logger.child({ scope: "alu:classify-gates" });

const here = dirname(fileURLToPath(import.meta.url));
const svg = readFileSync(resolve(here, "../src/schematic.svg"), "utf8");

// Match every self-closed <path .../> whether it spans multiple lines or not.
const PATH_RE = /<path\b([^>]*?)\/\s*>/gs;
const ATTR_RE = /\b([\w:-]+)\s*=\s*"([^"]*)"/gs;

interface P {
  id: string;
  d: string;
  style: string;
}
const paths: P[] = [];
for (const m of svg.matchAll(PATH_RE)) {
  const attrs: Record<string, string> = {};
  for (const a of m[1].matchAll(ATTR_RE)) attrs[a[1]] = a[2];
  if (attrs.id && attrs.d)
    paths.push({ id: attrs.id, d: attrs.d, style: attrs.style ?? "" });
}

// Strip the initial "M x,y" or "m x,y" so shapes compare by topology alone.
function normalize(d: string): string {
  return d.replace(/^\s*[Mm]\s+-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?\s*/, "").trim();
}

const kinds = {
  wire: paths.filter((p) => /fill\s*:\s*none/.test(p.style)),
  dotBlack: paths.filter(
    (p) => /fill\s*:\s*#000/.test(p.style) && /a\s+0\.635,0\.635/.test(p.d),
  ),
  gateBody: paths.filter((p) => /fill\s*:\s*#ffffff/.test(p.style)),
  otherBlack: paths.filter(
    (p) => /fill\s*:\s*#000/.test(p.style) && !/a\s+0\.635,0\.635/.test(p.d),
  ),
};

log.info(`total paths:   ${paths.length}`);
log.info(`  wires:       ${kinds.wire.length}`);
log.info(`  dots:        ${kinds.dotBlack.length}`);
log.info(`  gate bodies: ${kinds.gateBody.length}`);
log.info(`  other:       ${kinds.otherBlack.length}`);

// Group gate bodies by normalized shape
const shapeGroups = new Map<string, string[]>();
for (const p of kinds.gateBody) {
  const sig = normalize(p.d);
  if (!shapeGroups.has(sig)) shapeGroups.set(sig, []);
  shapeGroups.get(sig)!.push(p.id);
}

const sorted = [...shapeGroups.entries()].sort(
  (a, b) => b[1].length - a[1].length,
);
log.info(`\ndistinct gate-body shapes: ${sorted.length}\n`);
for (const [sig, ids] of sorted) {
  log.info(`=== ${ids.length} instance(s) ===`);
  log.info(`  shape: ${sig.substring(0, 140)}${sig.length > 140 ? "…" : ""}`);
  log.info(
    `  example ids: ${ids.slice(0, 5).join(", ")}${ids.length > 5 ? " …" : ""}`,
  );
  log.info();
}

// Also report other-black (likely inverter bubbles)
if (kinds.otherBlack.length) {
  log.info(
    `--- black non-dot paths (likely inverter bubbles / filled markers):`,
  );
  const byShape = new Map<string, number>();
  for (const p of kinds.otherBlack)
    byShape.set(normalize(p.d), (byShape.get(normalize(p.d)) ?? 0) + 1);
  for (const [sig, n] of [...byShape.entries()].sort((a, b) => b[1] - a[1])) {
    log.info(`  ${n}×  ${sig.substring(0, 120)}${sig.length > 120 ? "…" : ""}`);
  }
}
