import { test, expect } from "@playwright/test";

test.describe("mobile workbench layout", () => {
  test("simulate lesson persists mobile and desktop layouts to separate localStorage slots", async ({
    browser,
  }) => {
    test.setTimeout(120_000);

    // Fresh contexts so each width gets its own localStorage — proves the
    // two stores are independent.
    const mobile = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const desktop = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });

    const lessonUrl = "/en/units/tank-drive/programming/binding-motors-in-code";

    const mobilePage = await mobile.newPage();
    await mobilePage.goto(lessonUrl);
    await mobilePage.waitForFunction(
      () => localStorage.getItem("workbench:simulate:mobile") !== null,
      null,
      { timeout: 60_000 },
    );

    const desktopPage = await desktop.newPage();
    await desktopPage.goto(lessonUrl);
    await desktopPage.waitForFunction(
      () => localStorage.getItem("workbench:simulate") !== null,
      null,
      { timeout: 60_000 },
    );

    const mobileLayout = await mobilePage.evaluate(() =>
      localStorage.getItem("workbench:simulate:mobile"),
    );
    const desktopLayout = await desktopPage.evaluate(() =>
      localStorage.getItem("workbench:simulate"),
    );

    expect(mobileLayout, "mobile slot persisted").not.toBeNull();
    expect(desktopLayout, "desktop slot persisted").not.toBeNull();

    const mobileTree = JSON.parse(mobileLayout!);
    const desktopTree = JSON.parse(desktopLayout!);

    // Mobile = single stack with article + editor tabs together.
    expect(mobileTree.kind).toBe("stack");
    expect(mobileTree.tabs).toContain("article");
    expect(mobileTree.tabs).toContain("editor");
    expect(mobileTree.active).toBe("article");

    // Desktop = horizontal split at the root.
    expect(desktopTree.kind).toBe("split");

    await mobile.close();
    await desktop.close();
  });
});
