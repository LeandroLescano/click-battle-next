import {expect, test} from "@playwright/test";

import {restrictToLocalEmulators} from "./auth.utils";

test("labels the guest dialog, input and each social sign-in button", async ({
  page
}) => {
  const ipLookups: string[] = [];
  await page.route("**://*.ipify.org/**", (route) => {
    ipLookups.push(route.request().url());
    return route.abort();
  });
  await page.goto("/");
  const dialog = page.getByRole("dialog", {name: /log(in| in) with/i});
  await expect(
    dialog.getByRole("heading", {name: /log(in| in) with/i})
  ).toBeVisible();
  await expect(dialog.getByRole("textbox", {name: "Username"})).toBeVisible();
  for (const name of ["Google", "GitHub", "X"]) {
    await expect(dialog.getByRole("button", {name, exact: true})).toBeVisible();
  }
  await expect(dialog.locator("img:not([alt])")).toHaveCount(0);
  expect(ipLookups).toEqual([]);
});

test("keeps Choose reachable with a short landscape viewport", async ({
  page
}) => {
  await page.setViewportSize({width: 640, height: 340});
  await page.goto("/");
  const choose = page.getByRole("button", {name: "Choose"});
  await expect(choose).toBeVisible();
  await page.mouse.move(330, 240);
  await page.mouse.wheel(0, 700);
  await expect(choose).toBeInViewport({ratio: 0.95});
});

test("preserves the username, explains a failed sign-in and permits a retry", async ({
  page,
  baseURL
}) => {
  test.skip(
    !baseURL || !["localhost", "127.0.0.1"].includes(new URL(baseURL).hostname),
    "Local Firebase emulators only"
  );
  await restrictToLocalEmulators(page, baseURL);
  await page.goto("/");
  const dialog = page.getByRole("dialog");
  const field = dialog.getByPlaceholder("Username");
  const choose = dialog.getByRole("button", {name: "Choose"});
  await field.fill("guest-retry");
  const signup = /:9099\/identitytoolkit\.googleapis\.com\/v1\/accounts:signUp/;
  await page.route(signup, (route) => route.abort("internetdisconnected"), {
    times: 1
  });
  const failed = page.waitForEvent("requestfailed", {
    predicate: (req) => signup.test(req.url()),
    timeout: 5000
  });
  await Promise.all([failed, choose.click()]);
  await expect(dialog.getByRole("alert")).toHaveText(/try again/i);
  await expect(field).toHaveValue("guest-retry");
  await expect(choose).toBeEnabled();
  await choose.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Save my data", {exact: true})).toBeVisible();
});

test("a blocked social login returns control without dropping the guest name", async ({
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const dialog = page.getByRole("dialog");
  const field = dialog.getByPlaceholder("Username");
  await field.fill("guest-offline");
  const google = dialog.getByRole("button", {name: "Google"});
  await google.click();
  await expect(dialog.getByRole("alert")).toHaveText(/try again/i);
  await expect(google).toBeEnabled();
  await expect(field).toHaveValue("guest-offline");
  await dialog.getByRole("button", {name: "Choose"}).click();
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});
