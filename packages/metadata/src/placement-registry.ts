import type { PlacementTestDef } from "./placement";

// The glob is resolved by Vite at build time against this file's location.
// `packages/metadata/src/placement-registry.ts` → `content/placement/*.ts`
// is three directories up.
const modules = import.meta.glob<PlacementTestDef>(
  "../../../content/placement/*.ts",
  {
    eager: true,
    import: "default",
  },
);

const byId = new Map<string, PlacementTestDef>();
for (const def of Object.values(modules)) {
  if (byId.has(def.id)) {
    throw new Error(`placement: duplicate test id "${def.id}"`);
  }
  byId.set(def.id, def);
}

export function listPlacementTests(): readonly PlacementTestDef[] {
  return [...byId.values()];
}

export function getPlacementTest(id: string): PlacementTestDef | undefined {
  return byId.get(id);
}
