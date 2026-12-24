import { test, expect } from "@playwright/test";

// The lesson body is a `lazy()` chunk, so on the client it hydrates after its
// surroundings. The citation list depends on what the body registers and must
// hydrate along with it, or Solid throws a hydration mismatch.
test("lesson with citations hydrates without a mismatch", async ({ page }) => {
  const mismatches: string[] = [];
  const record = (text: string) => {
    if (/hydration mismatch|unhandled error/i.test(text)) mismatches.push(text);
  };
  page.on("console", (msg) => record(msg.text()));
  page.on("pageerror", (err) => record(err.message));

  await page.goto("/en/units/intro-to-week0/orientation/why-java");
  await page.waitForLoadState("networkidle");

  expect(mismatches).toEqual([]);
  await expect(page.locator("section#citations")).toHaveCount(1);
  await expect(page.locator("section#citations li")).toHaveCount(2);
  await expect(page.locator("#citation-ref-2")).toHaveText("[2]");
});
