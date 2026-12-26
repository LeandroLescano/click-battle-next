import {expect, test} from "./fixtures";

test("a guest can switch theme by keyboard without losing unrelated body styles", async ({
  hostPage: {page}
}) => {
  await page.setViewportSize({width: 320, height: 568});
  await page.evaluate(() => {
    document.body.classList.add("keep-this-class");
    document.body.style.setProperty("--keep-style", "demo");
  });
  const profile = page.getByRole("button", {name: "Profile", exact: true});
  await profile.click();
  const dialog = page.getByRole("dialog", {name: "Profile"});
  const theme = dialog.getByRole("combobox", {name: "Theme"});
  await expect(theme).toHaveValue("blue");
  await expect(theme.locator("option[value=custom]")).toHaveCount(0);
  await expect(
    dialog.locator("button input, button select, button button")
  ).toHaveCount(0);
  await expect(
    dialog.getByRole("button", {name: "Language, English"})
  ).toBeVisible();
  await theme.focus();
  await theme.press("ArrowDown");
  await theme.press("Enter");
  await expect(theme).toHaveValue("pink");
  await expect(page.locator("body")).toHaveClass(/theme-pink/);
  await expect(page.locator("body")).toHaveClass(/keep-this-class/);
  expect(
    await page.evaluate(() =>
      document.body.style.getPropertyValue("--keep-style")
    )
  ).toBe("demo");
  await page.reload();
  await expect(page.locator("body")).toHaveClass(/theme-pink/);
  await profile.click();
  await expect(theme).toHaveValue("pink");
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(320);
});

test("corrupt theme settings fall back without losing the session", async ({
  hostPage: {page}
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.evaluate(() => {
    localStorage.setItem("theme", "custom");
    localStorage.setItem("customColor", "invalid");
  });
  await page.reload();
  await expect(
    page.getByRole("button", {name: "Profile", exact: true})
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.body.style.getPropertyValue("--color-primary-300")
      )
    )
    .toMatch(/^#[0-9a-f]{6}$/);
  await page.evaluate(() => localStorage.setItem("theme", "unknown theme"));
  await page.reload();
  await expect(
    page.getByRole("button", {name: "Profile", exact: true})
  ).toBeVisible();
  await expect(page.locator("body")).toHaveClass(/theme-blue/);
  expect(
    await page.evaluate(() =>
      document.body.style.getPropertyValue("--color-primary-300")
    )
  ).toBe("");
  expect(errors).toEqual([]);
});

test("support link works without a third-party image request", async ({
  hostPage: {page}
}) => {
  const loads: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).hostname === "cdn.cafecito.app")
      loads.push(req.url());
  });
  await page.reload();
  const support = page.getByRole("link", {name: "Buy me a coffee"});
  await expect(support).toHaveAttribute(
    "href",
    "https://cafecito.app/leanlescano"
  );
  await expect(support).toHaveAttribute("rel", /noreferrer/);
  expect(loads).toEqual([]);
});
