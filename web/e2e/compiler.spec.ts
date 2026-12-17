import { test, expect } from "@playwright/test";

test.describe("teavm playground compile", () => {
  test("compiles hello-world and runs under ristretto", async ({
    page,
  }, testInfo) => {
    // Cold path pays the wasm instantiation + SDK fetch + JDK download -
    // give it room. Subsequent runs are seconds.
    test.setTimeout(240_000);

    const consoleAll: string[] = [];
    page.on("console", (msg) =>
      consoleAll.push(`[${msg.type()}] ${msg.text()}`),
    );
    page.on("pageerror", (err) =>
      consoleAll.push(`[pageerror] ${err.message}`),
    );

    await page.goto("/en/playground?s=main-hello-world");

    const runButton = page.getByTestId("playground-run");
    // CodeRunner shows "Loading editor…" while Monaco initializes behind
    // the client-only mount gate. Cold Vite dev loads can take 30+ s.
    await expect(runButton).toBeVisible({ timeout: 60_000 });

    // Prefetch is kicked off on mount. Wait for the JDK bundle to land
    // before clicking Run - the button auto-disables while bundleState is
    // "fetching" (isBusy() true), and we want the click to actually fire
    // a run, not sit on a disabled button.
    await expect(runButton).toBeEnabled({ timeout: 180_000 });

    await runButton.click();

    const output = page.getByTestId("playground-output");
    try {
      await expect(output).toContainText(/Hello/i, { timeout: 150_000 });
    } catch (e) {
      await testInfo.attach("browser-console", {
        body: consoleAll.slice(-80).join("\n"),
        contentType: "text/plain",
      });
      throw e;
    }
  });

  test("surfaces javac diagnostics on a syntax error", async ({ page }) => {
    test.setTimeout(120_000);

    await page.goto("/en/playground?s=main-hello-world");

    // Replace the editor contents with something that won't compile.
    // Monaco's textarea is focus-trapping; use the keyboard API via the
    // editor root.
    const editor = page.locator(".monaco-editor").first();
    await editor.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    await page.keyboard.type("class Broken { void x() { int z = ; } }");

    await page.getByRole("button", { name: "Run" }).click();

    const errorPanel = page.locator("div.text-red");
    await expect(errorPanel).toBeVisible({ timeout: 90_000 });
    await expect(errorPanel).toContainText(/error/i);
  });
});
