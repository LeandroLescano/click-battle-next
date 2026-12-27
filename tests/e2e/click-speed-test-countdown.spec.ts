import {expect, test} from "@playwright/test";

import {observeAnalytics, readAnalytics} from "./observe-analytics";

test.beforeEach(async ({page}) => {
  await observeAnalytics(page);
  await page.route(
    /google-analytics\.com|analytics\.google\.com|identitytoolkit\.googleapis\.com|firestore\.googleapis\.com/,
    (route) => route.abort()
  );
  await page.goto("/click-speed-test");
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
});

test("counts 3–2–1 without scoring, then gives five complete seconds", async ({
  page
}) => {
  await page.getByTestId("click-speed-test-start").click();
  const preparation = page.getByTestId("click-speed-test-countdown");
  const number = preparation.locator("strong");
  await expect(preparation).toBeDisabled();
  await expect(number).toHaveText("3");
  await preparation.dispatchEvent("click");
  await expect(page.locator(".cst-clicks strong")).toHaveText("0");
  await expect(page.getByTestId("click-speed-test-timer")).toHaveText("5.0s");
  await page.clock.runFor(999);
  await expect(number).toHaveText("3");
  await page.clock.runFor(1);
  await expect(number).toHaveText("2");
  await page.clock.runFor(1000);
  await expect(number).toHaveText("1");
  await page.clock.runFor(999);
  await expect(page.getByTestId("click-speed-test-button")).toHaveCount(0);
  await expect(page.getByTestId("click-speed-test-timer")).toHaveText("5.0s");
  await page.clock.runFor(1);
  const target = page.getByTestId("click-speed-test-button");
  await expect(target).toBeEnabled();
  await expect(page.getByTestId("click-speed-test-timer")).toHaveText("5.0s");
  await target.click({clickCount: 3});
  await page.clock.runFor(4999);
  await expect(page.getByTestId("click-speed-test-result")).toHaveCount(0);
  await expect(target).toBeEnabled();
  await page.clock.runFor(1);
  await expect(page.getByTestId("click-speed-test-result")).toBeVisible();
  await expect(page.getByTestId("click-speed-test-score-cps")).toHaveText(
    "0.6"
  );
  await expect(page.getByTestId("click-speed-test-retry")).toBeDisabled();
  await page.clock.runFor(600);
  await expect(page.getByTestId("click-speed-test-retry")).toBeEnabled();
});

test("retry resets the score and prepares again; start analytics fires only when play begins", async ({
  page
}) => {
  const starts = async () =>
    (await readAnalytics(page)).filter(
      (event) => event.name === "click_speed_test_start"
    ).length;
  await page.getByTestId("click-speed-test-start").click();
  await expect.poll(starts).toBe(0);
  await page.clock.runFor(3000);
  await expect.poll(starts).toBe(1);
  await page.getByTestId("click-speed-test-button").click({clickCount: 3});
  await page.clock.runFor(5000);
  // The guard timer starts in the effect for the rendered result.
  const retry = page.getByTestId("click-speed-test-retry");
  await expect(retry).toBeVisible();
  await expect(retry).toBeDisabled();
  await page.clock.runFor(600);
  await expect(retry).toBeEnabled();
  await retry.click();
  const preparation = page.getByTestId("click-speed-test-countdown");
  await expect(preparation.locator("strong")).toHaveText("3");
  await expect(preparation).toBeDisabled();
  await preparation.dispatchEvent("click");
  await expect(page.locator(".cst-clicks strong")).toHaveText("0");
  await expect(page.getByTestId("click-speed-test-timer")).toHaveText("5.0s");
  await expect.poll(starts).toBe(1);
  await page.clock.runFor(3000);
  await expect.poll(starts).toBe(2);
  await page.getByTestId("click-speed-test-button").click();
  await page.clock.runFor(5000);
  await expect(page.getByTestId("click-speed-test-score-cps")).toHaveText(
    "0.2"
  );
});

test("adjusting the system clock cannot shorten a CPS session or extend its timer", async ({
  page
}) => {
  await page.getByTestId("click-speed-test-start").click();
  await page.clock.runFor(3000);
  const target = page.getByTestId("click-speed-test-button");
  await expect(target).toBeEnabled();
  const initial = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(new Date(initial - 60_000));
  await page.clock.runFor(1000);
  await expect(page.getByTestId("click-speed-test-timer")).toHaveText("4.0s");
  await page.clock.setSystemTime(new Date(initial + 60_000));
  await target.click();
  await expect(page.locator(".cst-clicks strong")).toHaveText("1");
  await page.clock.runFor(3999);
  await expect(target).toBeEnabled();
  await page.clock.runFor(1);
  await expect(page.getByTestId("click-speed-test-score-cps")).toHaveText(
    "0.2"
  );
  expect(
    (await readAnalytics(page)).filter(
      (item) => item.name === "click_speed_test_complete"
    )
  ).toHaveLength(1);
});

test("keyboard users keep the pad and each physical press counts once", async ({
  page
}) => {
  const start = page.getByTestId("click-speed-test-start");
  await start.focus();
  await page.keyboard.press("Enter");
  const countdown = page.getByTestId("click-speed-test-countdown");
  await expect(countdown).toBeFocused();
  await expect(countdown).toBeDisabled();
  await page.keyboard.down("Space");
  await page.clock.runFor(3000);
  const pad = page.getByTestId("click-speed-test-button");
  await expect(pad).toBeFocused();
  await page.keyboard.up("Space");
  const score = page.locator(".cst-clicks strong");
  await expect(score).toHaveText("0");
  await page.keyboard.press("Space");
  await expect(score).toHaveText("1");
  for (let i = 0; i < 12; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(score).toHaveText("2");
  await page.keyboard.press("Enter");
  await page.clock.runFor(5000);
  await expect(page.getByTestId("click-speed-test-score-cps")).toHaveText(
    "0.6"
  );
  await expect(page.getByTestId("click-speed-test-result")).toBeFocused();
  await page.clock.runFor(600);
  await page.getByTestId("click-speed-test-retry").press("Enter");
  await expect(countdown).toBeFocused();
  await page.clock.runFor(3000);
  await expect(pad).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(score).toHaveText("1");
});

test("a held key does not generate extra CPS clicks", async ({page}) => {
  await page.getByTestId("click-speed-test-start").click();
  await page.clock.runFor(3000);
  await page.getByTestId("click-speed-test-button").focus();
  for (let i = 0; i < 12; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(page.locator(".cst-clicks strong")).toHaveText("1");
});

test("finishing does not move focus away from another control", async ({
  page
}) => {
  await page.getByTestId("click-speed-test-start").click();
  await page.clock.runFor(3000);
  const guide = page.locator(".cst-guide-link");
  await guide.focus();
  await page.clock.runFor(5000);
  await expect(page.getByTestId("click-speed-test-result")).toBeVisible();
  await expect(guide).toBeFocused();
});

test("a press begun during preparation cannot score on release", async ({
  page
}) => {
  await page.getByTestId("click-speed-test-start").click();
  const target = page.getByTestId("click-speed-test-countdown");
  await expect(target).toBeInViewport();
  const box = await target.boundingBox();
  if (!box) throw new Error("Missing countdown target");
  await page.mouse.move(box.x + 24, box.y + 24);
  await page.mouse.down();
  await page.clock.runFor(3000);
  await expect(page.getByTestId("click-speed-test-button")).toBeEnabled();
  await page.mouse.up();
  await expect(page.locator(".cst-clicks strong")).toHaveText("0");
  await page.mouse.click(box.x + 24, box.y + 24);
  await expect(page.locator(".cst-clicks strong")).toHaveText("1");
});

test("holding Space across the countdown boundary does not score", async ({
  page
}) => {
  await page.getByTestId("click-speed-test-start").press("Enter");
  await expect(page.getByTestId("click-speed-test-countdown")).toBeFocused();
  await page.keyboard.down("Space");
  await page.clock.runFor(3000);
  await expect(page.getByTestId("click-speed-test-button")).toBeFocused();
  await page.keyboard.up("Space");
  await expect(page.locator(".cst-clicks strong")).toHaveText("0");
  await page.keyboard.press("Space");
  await expect(page.locator(".cst-clicks strong")).toHaveText("1");
});

const setVisibility = async (
  page: import("@playwright/test").Page,
  hidden: boolean
) =>
  page.evaluate((isHidden) => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: isHidden
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: isHidden ? "hidden" : "visible"
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

for (const phase of ["countdown", "running"]) {
  test(`leaving during ${phase} abandons that attempt and offers a fresh five seconds`, async ({
    page
  }) => {
    await page.getByTestId("click-speed-test-start").click();
    await page.clock.runFor(1200);
    if (phase === "running") {
      await page.clock.runFor(2000);
      await page.getByTestId("click-speed-test-button").click({clickCount: 2});
    }
    await setVisibility(page, true);
    await setVisibility(page, true);
    await page.clock.runFor(9300);
    await setVisibility(page, false);
    await expect(
      page.getByText("Test interrupted", {exact: true})
    ).toBeVisible();
    await expect(page.getByTestId("click-speed-test-result")).toHaveCount(0);
    const events = (await readAnalytics(page)).filter(({name}) =>
      name.startsWith("click_speed_test_")
    );
    expect(
      events.filter((e) => e.name === "click_speed_test_start")
    ).toHaveLength(phase === "running" ? 1 : 0);
    expect(
      events.filter((e) => e.name === "click_speed_test_complete")
    ).toHaveLength(0);
    expect(
      events
        .filter((e) => e.name === "click_speed_test_interrupted")
        .map((e) => e.params.action)
    ).toEqual([phase]);
    await page.getByTestId("click-speed-test-start").click();
    await page.clock.runFor(3000);
    await expect(page.locator(".cst-clicks strong")).toHaveText("0");
    await expect(page.getByTestId("click-speed-test-timer")).toHaveText("5.0s");
    await page.getByTestId("click-speed-test-button").click();
    await page.clock.runFor(5000);
    await expect(page.getByTestId("click-speed-test-score-cps")).toHaveText(
      "0.2"
    );
    await setVisibility(page, true);
    await page.clock.runFor(600);
    await setVisibility(page, false);
    await expect(page.getByTestId("click-speed-test-retry")).toBeEnabled();
    await expect(page.getByTestId("click-speed-test-score-cps")).toHaveText(
      "0.2"
    );
    expect(
      (await readAnalytics(page)).filter(
        (e) => e.name === "click_speed_test_complete"
      )
    ).toHaveLength(1);
  });
}

for (const [locale, status, instruction] of [
  ["en", "Test interrupted", "Stay on this tab until the test ends."],
  ["es", "Test interrumpido", "Quedate en esta pestaña hasta el final."],
  ["pr", "Teste interrompido", "Fique nesta aba até o fim do teste."]
]) {
  test.describe(`short screen in ${locale}`, () => {
    test.use({locale, viewport: {width: 320, height: 568}});
    test("page exit during preparation explains how to retry", async ({
      page
    }) => {
      const start = page.getByTestId("click-speed-test-start");
      await start.click();
      await expect(
        page.getByTestId("click-speed-test-countdown")
      ).toBeDisabled();
      await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
      await expect(page.getByText(status, {exact: true})).toBeVisible();
      await expect(start).toContainText(instruction);
      await expect(start).toBeEnabled();
      await expect(start).toBeInViewport({ratio: 0.95});
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(320);
      await page.clock.runFor(8500);
      await expect(page.getByTestId("click-speed-test-result")).toHaveCount(0);
      await start.click();
      await page.clock.runFor(3000);
      await expect(page.getByTestId("click-speed-test-button")).toBeEnabled();
      await expect(page.locator(".cst-clicks strong")).toHaveText("0");
    });
  });
}
