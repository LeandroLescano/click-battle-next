import {expect, test} from "./fixtures";

test("room modes are one tab stop and support arrows and Home", async ({
  hostPage: {page}
}) => {
  const speed = page.getByRole("radio", {name: /Speed Battle/});
  const reaction = page.getByRole("radio", {name: /Reaction Battle/});
  await speed.focus();
  await page.keyboard.press("ArrowRight");
  await expect(reaction).toBeFocused();
  await expect(reaction).toHaveAttribute("aria-checked", "true");
  await expect(speed).toHaveAttribute("tabindex", "-1");
  await expect(page.getByLabel("Timer")).toHaveCount(0);
  await page.keyboard.press("Home");
  await expect(speed).toBeFocused();
  await expect(page.getByLabel("Timer")).toBeVisible();
  await page.keyboard.press("ArrowUp");
  await expect(reaction).toBeFocused();
});

test("ranking keyboard selection moves focus and labels the panel", async ({
  page
}) => {
  await page.goto("/ranking");
  const classic = page.getByRole("tab", {name: /Speed Battle/});
  const reaction = page.getByRole("tab", {name: /Reaction Battle/});
  await classic.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(reaction).toBeFocused();
  await expect(reaction).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("tabpanel", {name: /Reaction Battle/})
  ).toBeVisible();
  await page.keyboard.press("Home");
  await expect(classic).toBeFocused();
  await expect(
    page.getByRole("heading", {name: "Click masters"})
  ).toBeVisible();
});

test("the language menu supports keyboard changes, Escape and correctly sets the document language", async ({
  page
}) => {
  await page.goto("/how-to-play");
  const button = page.locator("#language-menu");
  await button.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt");
  await expect(
    page.getByRole("heading", {name: "Como começar uma Click Battle"})
  ).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt");
});

test("public pages have a single main landmark and no nested interactive controls", async ({
  page
}) => {
  for (const path of [
    "/how-to-play",
    "/ranking",
    "/click-speed-test",
    "/about/privacy-policy",
    "/about/terms-of-service",
    "/missing-page"
  ]) {
    await page.goto(path);
    await expect(page.getByRole("main"), path).toHaveCount(1);
    await expect(
      page.locator("a button,button a,button button"),
      path
    ).toHaveCount(0);
    await expect(page.getByRole("heading", {level: 1}), path).toHaveCount(1);
  }
});
