import { test, expect } from "@playwright/test";

test.describe("Ctrl+M tab-focus-mode indicator", () => {
  test("appears when enabled, disappears when toggled off", async ({
    page,
  }) => {
    test.setTimeout(180_000);

    await page.goto("/en/units/tank-drive/programming/binding-motors-in-code");

    const monacoTextarea = page.locator(".monaco-editor textarea").first();
    await expect(monacoTextarea).toBeAttached({ timeout: 120_000 });

    const indicator = page.getByText("Tab moves focus");
    await expect(indicator).toHaveCount(0);

    await monacoTextarea.focus();
    await page.keyboard.down("Control");
    await page.keyboard.press("m");
    await page.keyboard.up("Control");

    await expect(indicator).toBeVisible({ timeout: 10_000 });

    // Monaco's built-in tab-focus-mode toggle must still fire - the
    // indicator alone is just UI; what actually changes is Tab's effect
    // inside Monaco. Pressing Tab now should move focus out of the
    // editor rather than insert a tab character. A previous attempt
    // overrode Ctrl+M via `addCommand`, which flipped the chip but left
    // Tab behavior unchanged; this assertion guards that regression.
    await page.keyboard.press("Tab");
    const activeIsMonaco = await page.evaluate(() =>
      Boolean(document.activeElement?.closest(".monaco-editor")),
    );
    expect(activeIsMonaco).toBe(false);

    // Toggle back off; chip disappears.
    await monacoTextarea.focus();
    await page.keyboard.down("Control");
    await page.keyboard.press("m");
    await page.keyboard.up("Control");
    await expect(indicator).toHaveCount(0, { timeout: 5_000 });
  });
});
