import { test, expect } from "@playwright/test";

/**
 * The gate only has effect on non-anonymous sessions. For anonymous
 * visitors (which Playwright defaults to) it must be invisible and
 * must not block page load. Full GitHub-sign-in coverage needs a live
 * OAuth session and lives in a manual-verify checklist, not CI.
 */
test("anonymous visitor does not see the Terms gate modal", async ({
  page,
}) => {
  await page.goto("/en/");
  // Give the root effect a tick to run.
  await page.waitForLoadState("networkidle");
  const modal = page.getByText("Before you continue", { exact: false });
  await expect(modal).toHaveCount(0);
});
