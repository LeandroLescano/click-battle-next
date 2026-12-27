import {expect, test} from "@playwright/test";

test.use({viewport: {width: 320, height: 640}});

for (const [path, selector] of [
  ["/click-speed-test", '[aria-labelledby="click-speed-test-guide"]'],
  ["/about/privacy-policy", ".about-container"],
  ["/about/terms-of-service", ".about-container"]
] as const) {
  test("uses the local typefaces without clipping " + path, async ({page}) => {
    await page.goto(path);
    await expect(page.locator(selector)).toBeVisible();
    const result = await page.evaluate(async (rootSelector) => {
      await document.fonts.ready;
      const html = document.documentElement;
      const first = (list: string) =>
        list.split(",")[0].replace(/["']/g, "").trim();
      const get = (name: string) =>
        first(getComputedStyle(html).getPropertyValue(name));
      const hand = get("--font-handjet");
      const tiny = get("--font-tiny5");
      const fonts = new Set(
        Array.from(document.fonts)
          .filter((f) => f.status === "loaded")
          .map((f) => first(f.family))
      );
      const root = document.querySelector(rootSelector)!;
      const samples = Array.from(root.querySelectorAll("h1,h2,p,li,a"));
      const wordmark = document.querySelector(".cst-brand .font-tiny5");
      return {
        loaded: !!hand && fonts.has(hand),
        wordmark:
          !!tiny &&
          !!wordmark &&
          first(getComputedStyle(wordmark).fontFamily) === tiny &&
          fonts.has(tiny),
        elements: samples.length,
        mismatches: samples
          .filter((e) => first(getComputedStyle(e).fontFamily) !== hand)
          .map((e) => e.tagName),
        clipped: html.scrollWidth > html.clientWidth + 1
      };
    }, selector);
    expect(result.loaded).toBe(true);
    if (path === "/click-speed-test") expect(result.wordmark).toBe(true);
    expect(result.elements).toBeGreaterThan(3);
    expect(result.mismatches).toEqual([]);
    expect(result.clipped).toBe(false);
  });
}

test("the test and links remain usable when local fonts fail", async ({
  page
}) => {
  await page.route(/\.woff2(?:\?|$)/, (route) => route.abort());
  await page.goto("/click-speed-test");
  const start = page.getByRole("button", {name: /^Start test\b/i});
  await expect(start).toBeVisible();
  await start.click();
  await expect(page.getByTestId("click-speed-test-countdown")).toBeVisible();
  await expect(
    page.locator(
      '[aria-labelledby="click-speed-test-guide"] a[href="/how-to-play"]'
    )
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1
    )
  ).toBe(true);
});
