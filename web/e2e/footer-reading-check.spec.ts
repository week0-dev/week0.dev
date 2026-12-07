import { test, expect } from "@playwright/test";

test("reading lesson shows site footer", async ({ page }) => {
  // Navigate to course index to find a reading lesson URL
  await page.goto("/en");
  // First visible lesson link; relies on the home-page course index
  const firstLesson = page.locator('a[href*="/units/"]').first();
  await firstLesson.waitFor({ state: "visible", timeout: 15_000 });
  const href = await firstLesson.getAttribute("href");
  expect(href).toBeTruthy();
  await page.goto(href!);
  // Scroll to bottom to make footer visible
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const footer = page.locator('footer:has-text("Issues or questions")');
  await expect(footer).toBeVisible({ timeout: 15_000 });
});
