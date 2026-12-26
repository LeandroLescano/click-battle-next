import {expect, test} from "@playwright/test";

test("the 404 page fits a narrow phone even during its pointer animation", async ({
  page
}) => {
  await page.setViewportSize({width: 320, height: 568});
  await page.goto("/unknown-mobile");
  await expect(page.getByRole("link", {name: "Back to home"})).toBeInViewport();
  await expect(page.locator('img[src="/img-pointer.png"]')).toBeAttached();
  await expect(page.getByRole("img", {name: "pointer"})).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
});

test("landscape ranking supports scrolling and keyboard sign-in", async ({
  page
}) => {
  await page.setViewportSize({width: 844, height: 390});
  await page.goto("/ranking");
  const list = page.getByRole("region", {name: "Click masters"});
  await expect(list).toBeVisible();
  await list.focus();
  await expect(list).toBeFocused();
  await expect
    .poll(() => list.evaluate((el) => el.clientHeight))
    .toBeGreaterThan(100);
  const signup = page.getByRole("button", {name: "Sign up", exact: true});
  await signup.focus();
  await expect(signup).toBeInViewport();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", {name: "Google"})).toBeInViewport();
  await expect(dialog.getByRole("button", {name: "Cancel"})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(signup).toBeFocused();
});

test("the language menu closes when focus or a pointer leaves it", async ({
  page
}) => {
  await page.goto("/how-to-play");
  const button = page.getByRole("button", {name: /^(Language|Idioma),/});
  await button.click();
  await expect(page.getByRole("menuitem", {name: "English"})).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("menuitem", {name: "Português"})).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await button.click();
  await page.getByRole("heading", {level: 1}).click({position: {x: 1, y: 1}});
  await expect(button).toHaveAttribute("aria-expanded", "false");
});
