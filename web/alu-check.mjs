import { chromium } from "playwright";

const stories = [
  { id: "hardware-alu74181--in-container", label: "InContainer" },
  { id: "hardware-alu74181--narrow", label: "Narrow" },
  { id: "hardware-alu74181--in-reading-flow", label: "InReadingFlow" },
];

const browser = await chromium.launch();
try {
  for (const s of stories) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });
    await page.goto(`http://127.0.0.1:6006/iframe.html?id=${s.id}&viewMode=story`, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(1500);

    const result = await page.evaluate(() => {
      const root = document.querySelector("#storybook-root") || document.body;
      const svg = root.querySelector("svg");
      const textContent = root.textContent?.slice(0, 500) ?? "";
      return {
        hasSvg: !!svg,
        svgPaths: svg ? svg.querySelectorAll("path").length : 0,
        text: textContent,
      };
    });
    await page.screenshot({ path: `/tmp/alu-${s.label}.png`, fullPage: true });
    console.log(JSON.stringify({ story: s.label, ...result, errors }, null, 2));
    await page.close();
  }
} finally {
  await browser.close();
}
