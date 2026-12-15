import { test, expect } from "@playwright/test";

const LESSON = "/en/units/tank-drive/programming/binding-motors-in-code";

test.describe("Monaco editor accessibility", () => {
  test("hidden 'Enter code editor' button lets keyboard users focus Monaco", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto(LESSON);

    const monacoTextarea = page
      .getByRole("textbox", { name: /^Editing / })
      .first();
    await expect(monacoTextarea).toBeAttached({ timeout: 120_000 });

    const enterButton = page.getByRole("button", { name: "Enter code editor" });
    await expect(enterButton).toBeAttached();

    await enterButton.focus();
    const box = await enterButton.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(1);

    await enterButton.press("Enter");
    await expect(monacoTextarea).toBeFocused({ timeout: 5_000 });

    // Monaco's textarea announces via its aria-label option. We set
    // `Editing <path>` at construction and keep it in sync via
    // updateOptions whenever `props.path` changes.
    const ariaLabel = await monacoTextarea.getAttribute("aria-label");
    expect(ariaLabel ?? "").toMatch(/^Editing /);
  });

  test("Monaco is removed from the natural tab order", async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto(LESSON);

    const monacoTextarea = page
      .getByRole("textbox", { name: /^Editing / })
      .first();
    await expect(monacoTextarea).toBeAttached({ timeout: 120_000 });

    // Focus the hidden skip button and then Tab — focus must leave the
    // Monaco subtree entirely (Monaco's tabIndex is -1 by construction).
    const enterButton = page.getByRole("button", { name: "Enter code editor" });
    await enterButton.focus();
    await page.keyboard.press("Tab");

    const activeIsMonaco = await page.evaluate(() =>
      Boolean(document.activeElement?.closest(".monaco-editor")),
    );
    expect(activeIsMonaco).toBe(false);
  });
});
