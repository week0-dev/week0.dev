import { test, expect, type APIRequestContext } from "@playwright/test";

/** Path of the page's `og:image`, read from server HTML as a crawler would. */
async function ogImagePath(
  request: APIRequestContext,
  page: string,
): Promise<string> {
  const response = await request.get(page);
  expect(response.status()).toBe(200);
  const html = await response.text();
  const tag = html.match(/<meta[^>]*property="og:image"[^>]*>/)?.[0];
  const url = tag?.match(/content="([^"]+)"/)?.[1];
  if (!url) throw new Error(`no og:image on ${page}`);
  return new URL(url).pathname;
}

async function firstLessonPath(request: APIRequestContext): Promise<string> {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const path = sitemap.match(/\/en\/units\/[^/<]+\/[^/<]+\/[^/<]+(?=<)/)?.[0];
  if (!path) throw new Error("no lesson in the sitemap");
  return path;
}

test("og:image mirrors the page URL and serves a PNG", async ({ request }) => {
  const lesson = await firstLessonPath(request);
  const unit = lesson.split("/").slice(0, 4).join("/");

  for (const page of ["/en", "/pirate", "/en/about", unit, lesson]) {
    const path = await ogImagePath(request, page);
    expect(path).toBe(`/og${page}.png`);

    const image = await request.get(path);
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toBe("image/png");
    expect((await image.body()).subarray(1, 4).toString()).toBe("PNG");

    const etag = image.headers()["etag"];
    expect(etag).toBeTruthy();
    const revalidated = await request.get(path, {
      headers: { "If-None-Match": etag! },
    });
    expect(revalidated.status()).toBe(304);
  }
});

test("unknown pages and locales have no card", async ({ request }) => {
  for (const path of [
    "/og/en/units/nope.png",
    "/og/en/units/nope/nope/nope.png",
    "/og/nope.png",
  ]) {
    expect((await request.get(path)).status()).toBe(404);
  }
});

test("opening a card directly doesn't add a locale prefix", async ({
  page,
}) => {
  await page.goto("/og/en.png");
  await expect(page).toHaveURL(/\/og\/en\.png$/);
});

test("browsing never requests a card", async ({ page }) => {
  const requested: string[] = [];
  page.on("request", (r) => {
    const { pathname } = new URL(r.url());
    // The old loader warm-up was a server function carrying the card props.
    if (pathname.startsWith("/og/") || r.postData()?.includes("lessonCount")) {
      requested.push(r.url());
    }
  });

  await page.goto("/en");
  await page.waitForLoadState("networkidle");
  const unit = page.locator('a[href*="/en/units/"]').first();
  await unit.hover();
  await unit.click();
  await expect(page).toHaveURL(/\/en\/units\//);
  await page.waitForLoadState("networkidle");

  expect(requested).toEqual([]);
});
