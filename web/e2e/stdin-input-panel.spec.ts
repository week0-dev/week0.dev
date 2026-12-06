import { test, expect } from "@playwright/test";

test.describe("stdin → Input panel", () => {
  test("panel appears on first stdin read and bytes flow back", async ({
    page,
  }, testInfo) => {
    // Cold path: wasm instantiate + JDK download + first-run compile.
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
    await expect(runButton).toBeVisible({ timeout: 60_000 });
    await expect(runButton).toBeEnabled({ timeout: 180_000 });

    // Input panel must not exist before the program asks for stdin.
    await expect(page.getByTestId("playground-stdin")).toHaveCount(0);

    // Replace editor contents with a program that reads stdin and echoes.
    // One-byte-at-a-time avoids BufferedReader multi-read behavior, which
    // isn't what we're testing here — we care about the UI wiring.
    const editor = page.locator(".monaco-editor").first();
    await editor.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    await page.keyboard.type(
      `class Main {
  public static void main(String[] args) throws Exception {
    StringBuilder sb = new StringBuilder();
    int c;
    while ((c = System.in.read()) != -1 && c != (int) '\\n') {
      sb.append((char) c);
    }
    System.out.println("echo: " + sb.toString());
  }
}`,
    );

    await runButton.click();

    try {
      // Input panel appears on first stdin read — this is the whole
      // point of the feature.
      const stdinInput = page.getByTestId("playground-stdin-input");
      await expect(stdinInput).toBeVisible({ timeout: 150_000 });

      await stdinInput.fill("playwright");
      await stdinInput.press("Enter");

      const output = page.getByTestId("playground-output");
      await expect(output).toContainText("echo: playwright", {
        timeout: 60_000,
      });
    } catch (e) {
      await testInfo.attach("browser-console", {
        body: consoleAll.slice(-80).join("\n"),
        contentType: "text/plain",
      });
      throw e;
    }
  });
});
