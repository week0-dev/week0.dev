import type { PlacementTestDef } from "./placement";

const modules = import.meta.glob<PlacementTestDef>("../placement/*.ts", {
  eager: true,
  import: "default",
});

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
