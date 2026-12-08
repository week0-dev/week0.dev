import { chromium } from "/home/kennan/programming/learnrobotics.dev/web/node_modules/playwright/index.mjs";
import { mkdir } from "node:fs/promises";

const out = new URL("./screenshots/", import.meta.url).pathname;
await mkdir(out, { recursive: true });

const targets = [
  { name: "ref-index", url: "http://localhost:8765/index.html" },
  { name: "ref-course", url: "http://localhost:8765/course.html" },
  { name: "mine-index", url: "http://localhost:5173/en/" },
  { name: "mine-course", url: "http://localhost:5173/en/units/intro-to-java" },
];

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 900 },
});
const page = await ctx.newPage();
for (const t of targets) {
  await page.goto(t.url, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  // Pages with a scroll-inside-viewport shell (my course page uses
  // h-screen + overflow-y-auto on main) confuse fullPage. Grow the
  // viewport to the inner scroll height so everything paints.
  const h = await page.evaluate(() => {
    const el = document.querySelector("main") ?? document.body;
    return Math.max(
      el.scrollHeight,
      document.body.scrollHeight,
      document.documentElement.scrollHeight,
    );
  });
  await page.setViewportSize({
    width: 1280,
    height: Math.min(h + 100, 12000),
  });
  await page.waitForTimeout(300);
  await page.screenshot({
    path: `${out}${t.name}-full.png`,
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  console.log(`wrote ${t.name}-full.png (${h}px tall)`);
}
await browser.close();
