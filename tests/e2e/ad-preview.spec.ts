import {restrictToLocalEmulators} from "./auth.utils";
import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

async function expectNoLiveAds(page: Page) {
  await expect(
    page.locator('ins.adsbygoogle, script[src*="adsbygoogle"]')
  ).toHaveCount(0);
  expect(await page.evaluate(() => "adsbygoogle" in window)).toBe(false);
  expect((await readAnalytics(page)).map((e) => e.name)).not.toContain(
    "ad_slot_lifecycle"
  );
}

test.describe("sample ads", () => {
  test.skip(
    process.env.VERCEL_ENV !== "preview",
    "Run Next and Playwright with VERCEL_ENV=preview and local emulators."
  );

  test("one sample follows the rooms and resizes without starting AdSense", async ({
    hostPage,
    userPage
  }) => {
    const page = userPage.page;
    const sample = page.locator("[data-ad-preview]");
    await observeAnalytics(page);
    await page.setViewportSize({width: 1911, height: 897});
    await page.reload();
    await expect(sample).toHaveAttribute(
      "data-ad-preview",
      "home_rooms_desktop"
    );
    await expect(sample).toHaveCSS("width", "532px");
    await expect(sample).toHaveCSS("height", "180px");

    const roomName = `Lobby-${Date.now()}`;
    await hostPage.createRoom({roomName, gameMode: "reaction"});
    await expect(hostPage.page.locator("[data-ad-preview]")).toHaveCount(0);
    const room = page.getByRole("button", {name: new RegExp(roomName, "i")});
    await expect(room).toBeVisible();
    await expect(sample).toHaveCount(1);
    const expectBelowRoom = async () => {
      const box = await room.boundingBox();
      expect((await sample.boundingBox())!.y).toBeGreaterThan(
        box!.y + box!.height
      );
    };
    await expectBelowRoom();

    await page.setViewportSize({width: 804, height: 768});
    await expect(sample).toHaveAttribute(
      "data-ad-preview",
      "home_rooms_mobile"
    );
    await expect(sample).toHaveCSS("width", "149px");
    await expect(sample).toHaveCSS("height", "63px");
    await expectBelowRoom();
    await page.setViewportSize({width: 805, height: 768});
    await expect(sample).toHaveAttribute(
      "data-ad-preview",
      "home_rooms_desktop"
    );
    await expectNoLiveAds(page);
  });

  test("the ranking sample is limited to large screens", async ({
    page,
    baseURL
  }) => {
    await restrictToLocalEmulators(page, baseURL);
    await observeAnalytics(page);
    await page.setViewportSize({width: 1536, height: 864});
    await page.goto("/ranking");
    const sample = page.locator("[data-ad-preview]");
    await expect(sample).toHaveAttribute(
      "data-ad-preview",
      "ranking_bottom_desktop"
    );
    await expect(sample).toBeVisible();
    await page.setViewportSize({width: 1535, height: 864});
    await expect(sample).toHaveCount(0);
    await expectNoLiveAds(page);
  });
});
