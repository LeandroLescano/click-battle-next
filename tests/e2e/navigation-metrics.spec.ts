import {restrictToLocalEmulators} from "./auth.utils";
import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

const views = async (page: Page) =>
  (await readAnalytics(page))
    .filter((event) => event.name === "page_view")
    .map(({params}) => [params.page_location, params.page_referrer]);

test("client navigation, back and forward report exactly one view per screen", async ({
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  await observeAnalytics(page);
  const origin = new URL(baseURL!).origin;
  const guide = origin + "/how-to-play";
  const home = origin + "/";
  await page.goto("/how-to-play?pwd=synthetic#intro");
  const expected = [[guide, ""]];
  await expect.poll(() => views(page)).toEqual(expected);
  await page.locator('a[href="/"]').first().click();
  await expect(page.getByRole("button", {name: "Enter lobby"})).toBeEnabled();
  expected.push([home, guide]);
  await expect.poll(() => views(page)).toEqual(expected);
  await page.goBack();
  expected.push([guide, home]);
  await expect.poll(() => views(page)).toEqual(expected);
  await page.goForward();
  expected.push([home, guide]);
  await expect.poll(() => views(page)).toEqual(expected);
  await page.reload();
  await expect(page.getByRole("button", {name: "Enter lobby"})).toBeEnabled();
  await expect
    .poll(async () => (await views(page)).map(([url]) => url))
    .toEqual([home]);
});

test("a protected room reports one view without its key, access query or username", async ({
  hostPage,
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  const origin = new URL(baseURL!).origin;
  const id = await hostPage.createRoom({
    roomName: "PrivateLobby",
    password: "PrivateKey"
  });
  try {
    await observeAnalytics(page);
    await page.goto("/game/" + id + "?invite=1&pwd=synthetic#private");
    await expect.poll(() => views(page)).toEqual([[origin + "/game", ""]]);
    const recorded = JSON.stringify(await readAnalytics(page));
    for (const marker of [
      id,
      "PrivateLobby",
      "PrivateKey",
      "synthetic",
      "guesthost1",
      "invite=1",
      "#private"
    ])
      expect(recorded).not.toContain(marker);
  } finally {
    await hostPage.removeRoom(id);
  }
});
