import {restrictToLocalEmulators} from "./auth.utils";
import {expect, getTestAdminFirestore, test} from "./fixtures";

test.use({viewport: {width: 320, height: 640}});

test("the old ranking header fits the narrowest supported phone", async ({
  page
}) => {
  await page.goto("/legacy/ranking");
  await expect(
    page.getByRole("heading", {name: "Click masters"})
  ).toBeVisible();
  expect(
    await page.evaluate(async () => {
      await document.fonts.ready;
      return document.documentElement.scrollWidth <= innerWidth + 1;
    })
  ).toBe(true);
});

test("the legacy design notice leaves room for the create action", async ({
  userPage: {page}
}) => {
  await page.setViewportSize({width: 320, height: 640});
  await page.goto("/legacy");
  await expect(page.getByRole("dialog")).toBeHidden();
  const notice = page.locator(".toast.show");
  await expect(notice).toBeVisible();
  const create = page.getByRole("button", {name: "Create game", exact: true});
  await expect(create).toBeEnabled();
  const top = await notice.boundingBox();
  const action = await create.boundingBox();
  expect(top).not.toBeNull();
  expect(action).not.toBeNull();
  expect(top!.y + top!.height).toBeLessThanOrEqual(action!.y + 1);
  await notice.getByRole("button", {name: "Close"}).click();
  await expect(notice).toBeHidden();
  await expect(create).toBeVisible();
  await page.reload();
  await expect(create).toBeEnabled();
  await expect(notice).toBeHidden();
});

test("a late font swap keeps the legacy close button under the pointer", async ({
  userPage: {page}
}) => {
  let release!: () => void;
  const fontResponse = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\.woff2?(\?.*)?$/, async (route) => {
    await fontResponse;
    await route.continue();
  });
  const notice = page.locator(".toast.show");
  const close = notice.getByRole("button", {name: "Close"});
  try {
    await page.goto("/legacy", {waitUntil: "domcontentloaded"});
    await expect(close).toBeVisible();
    const before = (await close.boundingBox())!;
    expect(before.height).toBeGreaterThanOrEqual(44);
    await page.mouse.move(
      before.x + before.width / 2,
      before.y + before.height * 0.86
    );
    await page.mouse.down();
    release();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const after = (await close.boundingBox())!;
    expect(Math.abs(after.y - before.y)).toBeLessThan(2);
    expect(Math.abs(after.x - before.x)).toBeLessThan(2);
  } finally {
    release();
    await page.mouse.up();
  }
  await expect(notice).toBeHidden();
});

test("returning to the lobby restores its typography, scroll and controls", async ({
  userPage: {page}
}) => {
  await page.setViewportSize({width: 320, height: 640});
  const snapshot = async () => {
    await expect(page.getByTestId("home-mode-reaction")).toBeEnabled();
    return page.evaluate(async () => {
      await document.fonts.ready;
      const {textTransform, overflowY} = getComputedStyle(document.body);
      const button = getComputedStyle(
        document.querySelector('[data-testid="home-mode-reaction"]')!
      );
      const heading = getComputedStyle(document.querySelector("main h2")!);
      return {
        textTransform,
        overflowY,
        buttonTransform: button.textTransform,
        font: button.fontFamily,
        buttonSize: button.fontSize,
        headingColor: heading.color,
        headingSize: heading.fontSize,
        headingSpacing: heading.marginTop,
        fits: document.documentElement.scrollWidth <= innerWidth + 1
      };
    });
  };
  await page.goto("/");
  const lobby = await snapshot();
  await page.goto("/legacy");
  await page.getByRole("button", {name: "Try it now", exact: true}).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await snapshot()).toEqual(lobby);
  await page.getByTestId("home-mode-reaction").click();
  await expect(page.getByTestId("reaction-no-timer")).toBeVisible();
});

test("a historic bookmark uses one guest form and recovers from offline and duplicate names", async ({
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.name));
  const username = "taken-" + Date.now();
  const account = await getTestAdminFirestore()
    .collection("users")
    .add({username});
  try {
    await page.goto("/legacy");
    const field = page.getByRole("textbox", {name: "Username", exact: true});
    const submit = page.getByRole("button", {name: "Enter lobby", exact: true});
    await expect(field).toBeVisible();
    await expect(submit).toBeEnabled();
    const signup =
      /:9099\/identitytoolkit\.googleapis\.com\/v1\/accounts:signUp/;
    await page.route(signup, (r) => r.abort("internetdisconnected"), {
      times: 1
    });
    await field.fill(username);
    await submit.click();
    await expect(
      page.getByRole("region", {name: "Play as a guest"}).getByRole("alert")
    ).toHaveText(/try again/i);
    await expect(field).toHaveValue(username);
    await field.press("Enter");
    await expect(
      page.getByRole("region", {name: "Play as a guest"}).getByRole("alert")
    ).toHaveText(/not available/i, {
      timeout: 15000
    });
    await expect(field).toHaveValue(username);
    await field.fill("Guest" + Date.now());
    await field.press("Enter");
    await expect(
      page.getByRole("button", {name: "Create game", exact: true})
    ).toBeEnabled();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("textbox", {name: "Username", exact: true})
    ).toHaveCount(0);
    await page.getByRole("button", {name: "Save my data", exact: true}).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveCount(1);
    for (const provider of ["Google", "GitHub", "X"])
      await expect(
        dialog.getByRole("button", {name: provider, exact: true})
      ).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", {name: "Log out", exact: true}).click();
    await expect(field).toBeVisible();
    await expect(field).toHaveValue("");
    expect(errors).toEqual([]);
  } finally {
    await account.delete();
  }
});

test("the historic ranking lets a guest open and dismiss account options and return to the lobby", async ({
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  await page.goto("/legacy/ranking");
  await expect(page.getByRole("region", {name: "Click masters"})).toBeVisible();
  await page.getByRole("button", {name: "Sign up", exact: true}).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(1);
  await dialog.getByRole("button", {name: "Cancel", exact: true}).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("link", {name: "Go Back!"}).click();
  await expect(page).toHaveURL(/\/legacy$/);
  await expect(
    page.getByRole("textbox", {name: "Username", exact: true})
  ).toBeVisible();
});
