import { test, expect } from "@playwright/test";

const LESSON = "/units/behind-week0/authoring/our-mdx-variant";

// Lesson diagrams are drawn at build time: the page gets an SVG that follows
// the palette, and never downloads Mermaid.
test("lesson shows a static, themed mermaid diagram", async ({ page }) => {
  const problems: string[] = [];
  const record = (text: string) => {
    if (/hydration mismatch|unhandled error/i.test(text)) problems.push(text);
  };
  const mermaidRequests: string[] = [];
  page.on("console", (msg) => {
    record(msg.text());
  });
  page.on("pageerror", (err) => record(err.message));
  page.on("request", (req) => {
    if (/src\/mermaid\.ts|node_modules.*mermaid/.test(req.url())) {
      mermaidRequests.push(req.url());
    }
  });

  await page.goto(`/en${LESSON}`);
  await page.waitForLoadState("networkidle");

  const diagram = page.locator("svg.mermaid");
  await expect(diagram).toHaveCount(1);
  await expect(diagram).toBeVisible();
  await expect(diagram).toContainText("Driver station");
  expect(mermaidRequests).toEqual([]);
  expect(problems).toEqual([]);

  const nodeFill = () =>
    diagram
      .locator(".node rect")
      .first()
      .evaluate((el) => getComputedStyle(el).fill);
  const before = await nodeFill();
  await page.evaluate(() =>
    document.documentElement.style.setProperty(
      "--palette-app-backgroundOffset",
      "rgb(1, 2, 3)",
    ),
  );
  expect(before).not.toBe("rgb(1, 2, 3)");
  expect(await nodeFill()).toBe("rgb(1, 2, 3)");
});

test("lesson markdown keeps the diagram source", async ({ request }) => {
  const res = await request.get(`/en${LESSON}.md`);
  expect(res.ok()).toBe(true);
  const markdown = await res.text();
  expect(markdown).toContain(
    "```mermaid\nflowchart LR\n  A[Driver station] -->",
  );
  expect(markdown).not.toContain("<svg");
});
