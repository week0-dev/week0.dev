import { expect, test } from "@playwright/test";
import { readDebug, storyUrl } from "./helpers";
import type { PanelLayout, SplitNode } from "../src/types";

test("createPersistedLayout round-trips through localStorage on reload", async ({
  page,
}) => {
  const url = storyUrl("workbench-workbench--persisted-layout");

  // Clean slate.
  await page.goto(url);
  await page.evaluate(() => localStorage.removeItem("wb-story:persisted"));
  await page.reload();
  await page.waitForSelector('[data-testid="wb-root"]');

  // Directly rewrite the persisted layout - exercises the roundtrip without
  // depending on cross-library pointer semantics. Solid-resizable-panels'
  // drag path is covered in its own test suite; here we just want proof
  // that createPersistedLayout writes to localStorage and rehydrates.
  const mutatedSizes = [30, 70];
  await page.evaluate((sizes) => {
    const key = "wb-story:persisted";
    const current = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!current || current.kind !== "split") {
      throw new Error("expected initial split in localStorage");
    }
    const next = { ...current, sizes };
    localStorage.setItem(key, JSON.stringify(next));
  }, mutatedSizes);

  await page.reload();
  await page.waitForSelector('[data-testid="wb-root"]');
  const afterReload = await readDebug<PanelLayout>(page);
  if (afterReload.kind !== "split") throw new Error("expected split root");
  const restoredSizes = (afterReload as SplitNode).sizes;
  expect(restoredSizes).toEqual(mutatedSizes);
});
