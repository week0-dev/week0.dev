import { test, expect } from "@playwright/test";

// The editor's markdown preview draws ```mermaid fences in the browser, and
// loads Mermaid only once there is one to draw.
test("markdown preview draws a typed mermaid fence", async ({ page }) => {
  const mermaidRequests: string[] = [];
  page.on("request", (req) => {
    if (/src\/mermaid\.ts|node_modules.*mermaid/.test(req.url()))
      mermaidRequests.push(req.url());
  });

  await page.goto("/en/units/intro-to-week0/orientation/editor-tour");
  await expect(page.locator(".monaco-editor textarea")).toHaveCount(1, {
    timeout: 15_000,
  });
  const preview = page.getByTestId("wb-stack-preview-col").getByRole("article");
  await expect(preview).toContainText("Welcome to week0.dev!");
  expect(mermaidRequests).toEqual([]);

  await page.locator(".monaco-editor").first().click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(
    "# Hi\n\n```mermaid\nflowchart LR\n  A[Driver station] --> B[Robot]\n```\n\nend",
  );

  const diagram = preview.locator("svg.mermaid");
  await expect(diagram).toBeVisible({ timeout: 15_000 });
  await expect(diagram).toContainText("Driver station");
  await expect(preview.locator("code.language-mermaid")).toHaveCount(0);

  // Editing the prose keeps the drawn diagram.
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" of file");
  await expect(preview).toContainText("end of file");
  await expect(diagram).toBeVisible();

  // Invalid syntax falls back to the code block.
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText("```mermaid\nflowchart LR\n  A -->\n```");
  await expect(preview.locator("code.language-mermaid")).toContainText("A -->");
  await expect(diagram).toHaveCount(0);
});
