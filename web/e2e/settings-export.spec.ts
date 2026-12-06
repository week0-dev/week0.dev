import { test, expect } from "@playwright/test";

/**
 * Visits /settings, clicks "Download archive", and confirms the browser
 * receives an application/zip download. The server builds the zip from
 * every user-owned table; this spec only asserts the delivery contract.
 */
test("settings: Export everything downloads a zip", async ({ page }) => {
  await page.goto("/en/settings");

  const link = page.getByRole("link", { name: "Download archive" });
  await expect(link).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await link.click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(/^week0-export-.+\.zip$/);
});
