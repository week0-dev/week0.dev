import { expect, test } from "@playwright/test";
import { dragFromTo, readDebug, storyUrl } from "./helpers";
import type { PanelLayout } from "../src/types";

test.describe("drag tab to each edge creates a split", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(storyUrl("workbench-workbench--drag-split-target"));
    await page.waitForSelector('[data-testid="wb-stack-right"]');
  });

  for (const { edge, dx, dy } of [
    { edge: "right", dx: 0.95, dy: 0.5 },
    { edge: "left", dx: 0.05, dy: 0.5 },
    { edge: "top", dx: 0.5, dy: 0.2 },
    { edge: "bottom", dx: 0.5, dy: 0.85 },
  ] as const) {
    test(`edge=${edge}`, async ({ page }) => {
      const sourceTab = page.locator(
        '[data-stack-id="left"][data-tab-id="readme"]',
      );
      const targetStack = page.locator('[data-testid="wb-stack-right"]');

      const sourceBox = await sourceTab.boundingBox();
      const targetBox = await targetStack.boundingBox();
      if (!sourceBox || !targetBox) throw new Error("missing boxes");

      await dragFromTo(
        page,
        {
          x: sourceBox.x + sourceBox.width / 2,
          y: sourceBox.y + sourceBox.height / 2,
        },
        {
          x: targetBox.x + targetBox.width * dx,
          y: targetBox.y + targetBox.height * dy,
        },
      );

      const layout = await readDebug<PanelLayout>(page);
      // The tab 'readme' should now be in a stack placed on the correct side
      // of the former 'right' stack within a split.
      const found = findReadme(layout);
      expect(found).not.toBeNull();
      // The split should be in the expected direction.
      const direction = expectedDirection(edge);
      const splitDir = found?.splitDirection;
      expect(splitDir).toBe(direction);
      // And the moving tab should be on the expected side.
      expect(found?.sideOfTarget).toBe(edgeToSide(edge));
    });
  }
});

function expectedDirection(edge: string): "horizontal" | "vertical" {
  return edge === "left" || edge === "right" ? "horizontal" : "vertical";
}

function edgeToSide(edge: string): "first" | "second" {
  return edge === "left" || edge === "top" ? "first" : "second";
}

function findReadme(layout: PanelLayout): {
  splitDirection: "horizontal" | "vertical";
  sideOfTarget: "first" | "second";
} | null {
  if (layout.kind !== "split") return null;
  // Walk every split; look for one where one child is a stack containing readme
  // and the other child is a stack containing the former right-stack's tabs.
  function walk(node: PanelLayout): ReturnType<typeof findReadme> {
    if (node.kind === "stack") return null;
    for (let i = 0; i < node.children.length; i++) {
      const a = node.children[i];
      if (
        a.kind === "stack" &&
        a.tabs.includes("readme") &&
        a.tabs.length === 1
      ) {
        for (let j = 0; j < node.children.length; j++) {
          if (j === i) continue;
          const b = node.children[j];
          if (b.kind === "stack" && b.tabs.includes("terminal")) {
            return {
              splitDirection: node.direction,
              sideOfTarget: i < j ? "first" : "second",
            };
          }
        }
      }
    }
    for (const c of node.children) {
      const nested = walk(c);
      if (nested) return nested;
    }
    return null;
  }
  return walk(layout);
}
