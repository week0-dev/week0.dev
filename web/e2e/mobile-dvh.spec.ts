import { test, expect } from "@playwright/test";

test.describe("mobile browser-chrome-aware height", () => {
  test("lesson route uses h-dvh so container matches visible viewport", async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const ctx = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const page = await ctx.newPage();
    await page.goto("/en/units/tank-drive/programming/binding-motors-in-code");

    // Root container of the lesson route — the <div> directly under <body>'s
    // first content node. Grab the computed height and compare to the
    // visible viewport height. In Playwright the viewport is fixed (no
    // browser chrome), so h-dvh and h-vh resolve to the same number —
    // but the computed CSS value should literally be `100dvh` or its
    // resolved pixel value. We assert the computed inline style resolves
    // to the viewport height (no overflow).
    const rootHeightPx = await page
      .locator("body > div")
      .first()
      .evaluate((el) => Math.round(el.getBoundingClientRect().height));
    expect(rootHeightPx).toBe(812);

    // And that the stylesheet keyword is `dvh`, not `vh`.
    const heightProperty = await page
      .locator("body > div")
      .first()
      .evaluate((el) => {
        return {
          computed: window.getComputedStyle(el).height,
          rule: el.className,
        };
      });
    expect(heightProperty.rule).toContain("h-dvh");

    await ctx.close();
  });
});
