import { test, expect } from "@playwright/test";

test.describe.configure({ retries: 2 });

test("collapsing a course toggles aria-expanded and writes to the server", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/en");
  // Let Solid hydrate. Without this, dev-mode clicks occasionally land
  // before the context provider is wired up and silently no-op.
  await page.waitForLoadState("networkidle");

  const toggle = page
    .locator("button[aria-expanded]")
    .filter({ hasText: "Introduction to week0.dev" })
    .first();

  await expect(toggle).toHaveAttribute("aria-expanded", "true");

  const writePromise = page.waitForResponse(
    (r) => r.url().includes("/_serverFn/") && r.request().method() === "POST",
    { timeout: 10_000 },
  );
  await toggle.click();
  const writeResponse = await writePromise;
  expect(writeResponse.ok()).toBe(true);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");

  await context.close();
});
