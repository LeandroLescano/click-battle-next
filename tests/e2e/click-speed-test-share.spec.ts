import {expect, test, type Page} from "@playwright/test";

import {observeAnalytics, readAnalytics} from "./observe-analytics";

type ShareTest = {copies: string[]; sent: ShareData[]; release?: () => void};
type Simulated = typeof window & {scoreCalls: ShareTest};
const observed = (page: Page) =>
  page.evaluate(() => {
    const {copies, sent} = (window as Simulated).scoreCalls;
    return {copies, sent};
  });
async function setup(
  page: Page,
  baseURL: string,
  mode: "copy" | "share" | "cancel" | "denied" | "blocked" | "slow"
) {
  const origin = new URL(baseURL).origin;
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort()
  );
  await observeAnalytics(page);
  await page.addInitScript((behavior) => {
    const calls: ShareTest = {copies: [], sent: []};
    (window as Simulated).scoreCalls = calls;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          calls.copies.push(text);
          if (behavior === "slow") {
            await new Promise<void>((resolve) => {
              calls.release = resolve;
            });
          }
          if (behavior === "blocked" || behavior === "slow")
            throw new DOMException("Unavailable", "NotAllowedError");
        }
      }
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value:
        behavior === "copy" || behavior === "blocked" || behavior === "slow"
          ? undefined
          : async (payload: ShareData) => {
              calls.sent.push(payload);
              if (behavior === "cancel")
                throw new DOMException("Cancelled", "AbortError");
              if (behavior === "denied")
                throw new DOMException("Denied", "NotAllowedError");
              await new Promise<void>((resolve) => {
                calls.release = resolve;
              });
            }
    });
  }, mode);
}
async function freeze(page: Page) {
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
}
async function finish(page: Page, count: number, retry = false) {
  await page
    .getByTestId(retry ? "click-speed-test-retry" : "click-speed-test-start")
    .click();
  await expect(page.getByTestId("click-speed-test-countdown")).toBeVisible();
  await page.clock.runFor(3000);
  if (count)
    await page
      .getByTestId("click-speed-test-button")
      .click({clickCount: count});
  await page.clock.runFor(5001);
  const share = page.getByTestId("click-speed-test-share");
  await expect(share).toBeDisabled();
  await share.dispatchEvent("click");
  await page.clock.runFor(600);
  await expect(share).toBeEnabled();
  return share;
}

test("one native action shares a clean link that a friend can play later", async ({
  page,
  browser,
  baseURL
}) => {
  await setup(page, baseURL!, "share");
  await page.goto("/click-speed-test?name=abc&pwd=private#score=640");
  await freeze(page);
  const share = await finish(page, 3);
  await expect(page.locator(".cst-result-summary")).toContainText(
    "Below the target"
  );
  expect(await observed(page)).toEqual({copies: [], sent: []});
  await share.click();
  await share.dispatchEvent("click");
  const {copies, sent} = await observed(page);
  expect(copies).toEqual([]);
  expect(sent).toEqual([
    {
      title: "Click Battle",
      url: new URL("/click-speed-test#score=3", baseURL).href,
      text: expect.stringContaining("0.6 CPS")
    }
  ]);
  await page.evaluate(() => (window as Simulated).scoreCalls.release?.());
  await expect
    .poll(async () =>
      (await readAnalytics(page)).filter(
        (x) => x.name === "click_speed_test_share"
      )
    )
    .toMatchObject([{params: {method: "native", outcome: "returned"}}]);
  expect(JSON.stringify(await readAnalytics(page))).not.toMatch(
    /#score=|640|private|name=abc/
  );

  const receiver = await browser.newPage({viewport: {width: 320, height: 568}});
  try {
    await setup(receiver, baseURL!, "copy");
    await receiver.goto(sent[0].url!);
    await expect(receiver.getByTestId("click-speed-test-target")).toHaveText(
      "Clicks to beat · 3"
    );
    await expect(receiver.getByTestId("click-speed-test-start")).toContainText(
      "Play challenge"
    );
    await expect(receiver.getByTestId("click-speed-test-start")).toBeInViewport(
      {ratio: 1}
    );
    expect(
      (await readAnalytics(receiver)).filter(
        (x) => x.name === "click_speed_test_view"
      )
    ).toMatchObject([{params: {entry_point: "score_link"}}]);
    await receiver.locator(".cst-guide-link").click();
    await expect(receiver).toHaveURL(/#click-speed-test-guide$/);
    await freeze(receiver);
    await finish(receiver, 3);
    await expect(receiver.locator(".cst-result-summary")).toContainText(
      "You tied the score"
    );
    const next = await finish(receiver, 4, true);
    await expect(receiver.locator(".cst-result-summary")).toContainText(
      "You beat the score"
    );
    await next.dispatchEvent("keydown", {key: "Enter", repeat: true});
    await next.press("Enter");
    await expect(receiver.getByText("Challenge link copied")).toBeVisible();
    await receiver.clock.runFor(3001);
    await expect(next).toContainText("Copy challenge link");
    expect(await observed(receiver)).toEqual({
      sent: [],
      copies: [new URL("/click-speed-test#score=4", baseURL).href]
    });
    await expect(
      receiver.getByTestId("click-speed-test-challenge")
    ).toHaveAttribute("href", "/?entry_point=click_speed_test");
  } finally {
    await receiver.close();
  }
});

test("cancelling a system share preserves the result without copying or showing a failure", async ({
  page,
  baseURL
}) => {
  await setup(page, baseURL!, "cancel");
  await page.goto("/click-speed-test#score=0");
  await freeze(page);
  const button = await finish(page, 0);
  await button.click();
  await expect
    .poll(async () =>
      (await readAnalytics(page)).filter(
        (x) => x.name === "click_speed_test_share"
      )
    )
    .toMatchObject([{params: {method: "native", outcome: "cancel"}}]);
  expect((await observed(page)).copies).toEqual([]);
  await expect(page.getByTestId("click-speed-test-score-cps")).toHaveText(
    "0.0"
  );
  await expect(page.getByTestId("click-speed-test-retry")).toBeEnabled();
  await expect(page.locator(".cst-share input")).toHaveCount(0);
});

for (const [locale, behavior, copy] of [
  ["en", "blocked", "Select and copy the link"],
  ["es", "denied", "Seleccioná y copiá el enlace"],
  ["pr", "blocked", "Selecione e copie o link"]
] as const) {
  test(`unavailable sharing shows a selectable link in ${locale}`, async ({
    page,
    baseURL
  }) => {
    await setup(page, baseURL!, behavior);
    await page
      .context()
      .addCookies([{name: "i18next", value: locale, url: baseURL!}]);
    await page.setViewportSize({width: 320, height: 568});
    await page.emulateMedia({colorScheme: "dark"});
    await page.goto("/click-speed-test#score=abc");
    await freeze(page);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByTestId("click-speed-test-start")).toBeInViewport({
      ratio: 1
    });
    const button = await finish(page, 1);
    await expect(button).toBeInViewport({ratio: 1});
    await expect(page.getByTestId("click-speed-test-target")).toHaveCount(0);
    await button.click();
    const link = page.getByLabel(copy);
    await expect(link).toBeVisible();
    const safe = new URL("/click-speed-test#score=1", baseURL).href;
    await expect(link).toHaveValue(safe);
    await expect(link).toBeFocused();
    expect(
      await link.evaluate((element: HTMLInputElement) => [
        element.selectionStart,
        element.selectionEnd
      ])
    ).toEqual([0, safe.length]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
    if (behavior === "denied")
      expect((await observed(page)).copies).toEqual([]);
    await page.getByTestId("click-speed-test-retry").click();
    await expect(link).toHaveCount(0);
  });
}

test("a delayed clipboard refusal never moves focus away from another control", async ({
  page,
  baseURL
}) => {
  await setup(page, baseURL!, "slow");
  await page.goto("/click-speed-test");
  await freeze(page);
  const share = await finish(page, 3);
  await share.press("Enter");
  await expect(share).toHaveAttribute("aria-disabled", "true");
  const retry = page.getByTestId("click-speed-test-retry");
  await retry.focus();
  await page.evaluate(() => (window as Simulated).scoreCalls.release?.());
  await expect(page.getByLabel("Select and copy the link")).toBeVisible();
  await expect(retry).toBeFocused();
  expect((await observed(page)).copies).toHaveLength(1);
});
