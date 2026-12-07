import { expect, test } from "@playwright/test";
import { dragFromTo, readDebug, storyUrl } from "./helpers";
import type { PanelLayout } from "../src/types";

test.describe("drag reorder within a stack", () => {
  test("drag first tab past the last reorders to the end", async ({ page }) => {
    await page.goto(storyUrl("workbench-workbench--six-tabs-reorder"));
    await page.waitForSelector('[data-stack-id="root"]');

    const firstTab = page.locator(
      '[data-stack-id="root"][data-tab-id="readme"]',
    );
    const lastTab = page.locator(
      '[data-stack-id="root"][data-tab-id="inspector"]',
    );

    const fb = await firstTab.boundingBox();
    const lb = await lastTab.boundingBox();
    if (!fb || !lb) throw new Error("missing boxes");

    // Drag past the right edge of the last tab so the insertion index lands
    // at tabs.length (end of list).
    await dragFromTo(
      page,
      { x: fb.x + fb.width / 2, y: fb.y + fb.height / 2 },
      { x: lb.x + lb.width + 20, y: lb.y + lb.height / 2 },
    );

    const layout = await readDebug<PanelLayout>(page);
    if (layout.kind !== "stack") throw new Error("expected stack root");
    // readme was at index 0; dragging past the end should land it at the
    // last position.
    expect(layout.tabs[layout.tabs.length - 1]).toBe("readme");
  });
});
