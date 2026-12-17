import { test, expect } from "@playwright/test";

// Minimal smoke for Wave 7's OfflineModal rewrite. Confirms the modal
// opens, renders the Units heading + Dependencies panel, and lets us
// expand a unit to reveal chapters.

test("offline modal opens with Units + Dependencies panes", async ({
  page,
}) => {
  await page.goto("/en");
  // Wait for hydration - the topbar button's onClick handler is wired
  // up by Solid during hydration, not during SSR, so a click fired
  // before hydration bounces off the plain markup.
  await page.waitForLoadState("networkidle");
  await page
    .getByRole("button", { name: "Offline access" })
    .click({ force: true });

  const dialog = page.locator('[role="dialog"]').first();
  await expect(dialog).toBeVisible({ timeout: 10_000 });

  // Left pane.
  await expect(dialog.getByText("Download all lessons")).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Units" })).toBeVisible();

  // Right pane.
  await expect(
    dialog.getByRole("heading", { name: "Dependencies" }),
  ).toBeVisible();
});

test("expanding a unit reveals chapters", async ({ page }) => {
  await page.goto("/en");
  await page.waitForLoadState("networkidle");
  await page
    .getByRole("button", { name: "Offline access" })
    .click({ force: true });
  const dialog = page.locator('[role="dialog"]').first();
  await expect(dialog).toBeVisible({ timeout: 10_000 });

  const firstExpand = dialog.getByRole("button", { name: "Expand" }).first();
  await firstExpand.click();

  await expect(
    dialog.getByRole("button", { name: "Collapse" }).first(),
  ).toBeVisible();
});
