import {expect, test} from "./fixtures";

for (const [lang, title] of [
  ["en", "Room open in another tab"],
  ["es", "Sala abierta en otra pestaña"],
  ["pr", "Sala aberta em outra aba"]
] as const) {
  test(
    "the other-tab message stays readable after rotation • " + lang,
    async ({userPage, baseURL}) => {
      const page = userPage.page;
      await page
        .context()
        .addCookies([{name: "i18next", value: lang, url: baseURL!}]);
      await page.setViewportSize({width: 320, height: 480});
      await page.goto("/?otherTab=true");
      const dialog = page.getByRole("dialog", {name: title});
      const heading = dialog.getByRole("heading", {name: title});
      await expect(heading).toBeVisible();
      await expect(page).toHaveURL("/");
      const fonts = await dialog.evaluate(async (panel) => {
        await document.fonts.ready;
        const root = getComputedStyle(document.documentElement);
        const family = (s: string) =>
          s.split(",")[0].replace(/["']/g, "").trim();
        const names = ["--font-handjet", "--font-tiny5"]
          .map((k) => family(root.getPropertyValue(k)))
          .filter(Boolean);
        const loaded = Array.from(document.fonts)
          .filter((t) => t.status === "loaded")
          .map((t) => family(t.family));
        return Array.from(panel.querySelectorAll("h2,p,button")).map((el) => {
          const font = family(getComputedStyle(el).fontFamily);
          return (
            names.includes(font) &&
            loaded.includes(font) &&
            el.scrollWidth <= el.clientWidth + 1
          );
        });
      });
      expect(fonts).toEqual([true, true, true]);
      await page.setViewportSize({width: 568, height: 280});
      const accept = dialog.getByRole("button");
      // Rotation should not require scrolling to find the sole action.
      await expect(accept).toBeInViewport({ratio: 0.98});
      expect((await accept.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(
        await accept.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
      ).toBeGreaterThanOrEqual(18);
      await accept.click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("dialog", {name: title})).toHaveCount(0);
    }
  );
}
