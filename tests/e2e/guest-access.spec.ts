import {expect, test} from "@playwright/test";

import {restrictToLocalEmulators} from "./auth.utils";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

test("labels the guest form, input and each social sign-in button", async ({
  page
}) => {
  const ipLookups: string[] = [];
  await page.route("**://*.ipify.org/**", (route) => {
    ipLookups.push(route.request().url());
    return route.abort();
  });
  await page.goto("/");
  const entry = page.getByRole("region", {name: "Play as a guest"});
  await expect(
    entry.getByRole("heading", {name: "Play as a guest"})
  ).toBeVisible();
  await expect(entry.getByRole("textbox", {name: "Username"})).toBeVisible();
  for (const name of ["Google", "GitHub", "X"]) {
    await expect(entry.getByRole("button", {name, exact: true})).toBeVisible();
  }
  await expect(entry.locator("img:not([alt])")).toHaveCount(0);
  expect(ipLookups).toEqual([]);
});

test("keeps Enter lobby reachable with a short landscape viewport", async ({
  page
}) => {
  await page.setViewportSize({width: 640, height: 340});
  await page.goto("/");
  const choose = page.getByRole("button", {name: "Enter lobby"});
  await expect(choose).toBeVisible();
  await expect(choose).toBeEnabled();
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
  const entry = page.getByRole("region", {name: "Play as a guest"});
  const field = entry.getByRole("textbox", {name: "Username", exact: true});
  const choose = entry.getByRole("button", {name: "Enter lobby"});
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
  await expect(entry.getByRole("alert")).toHaveText(/try again/i);
  await expect(field).toHaveValue("guest-retry");
  await expect(choose).toBeEnabled();
  await choose.click();
  await expect(entry).toHaveCount(0);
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
  const entry = page.getByRole("region", {name: "Play as a guest"});
  const field = entry.getByRole("textbox", {name: "Username", exact: true});
  await field.fill("guest-offline");
  const google = entry.getByRole("button", {name: "Google"});
  await google.click();
  await expect(entry.getByRole("alert")).toHaveText(/try again/i);
  await expect(google).toBeEnabled();
  await expect(field).toHaveValue("guest-offline");
  await entry.getByRole("button", {name: "Enter lobby"}).click();
  await expect(entry).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("renders the game, public links and entry clearly when page scripts do not load", async ({
  page
}) => {
  await page.route("**/*", (r) =>
    r.request().resourceType() === "script" ? r.abort() : r.continue()
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", {name: "Click Battle!", level: 1})
  ).toBeVisible();
  const nav = page.getByRole("navigation", {name: "Explore Click Battle"});
  await expect(nav.getByRole("link")).toHaveCount(3);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Enter lobby"})).toBeDisabled();
  const link = nav.getByRole("link", {name: "Try the Click Speed Test"});
  await expect(link).toBeInViewport();
  await link.click();
  await expect(page).toHaveURL(/\/click-speed-test$/);
  await expect(
    page.getByRole("heading", {level: 1, name: /Click Speed Test/})
  ).toBeVisible();
});

test("a guest can change language before entering and use Enter without sending their name to analytics", async ({
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  await observeAnalytics(page);
  await page.goto("/");
  const username = "SimpleGuest";
  const field = page.getByRole("textbox", {name: "Username", exact: true});
  await expect(page.getByRole("button", {name: "Enter lobby"})).toBeEnabled();
  await field.fill("   ");
  await field.press("Enter");
  await expect(
    page.getByRole("region", {name: "Play as a guest"}).getByRole("alert")
  ).toHaveText("Username must be 3-25 characters");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveAccessibleDescription(
    "Username must be 3-25 characters"
  );
  await field.fill(username);
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", {name: /^Language,/}).click();
  await page.getByRole("menuitem", {name: "Español"}).click();
  await expect(
    page.getByRole("heading", {name: "Jugá como invitado"})
  ).toBeVisible();
  const es = page.getByRole("textbox", {name: "Nombre de usuario"});
  await expect(es).toHaveValue(username);
  await es.press("Enter");
  await expect(page.getByRole("button", {name: "Crear partida"})).toBeEnabled();
  const events = await readAnalytics(page);
  expect(
    events.filter((e) => e.name === "guest_entry").map((e) => e.params)
  ).toMatchObject([
    {entry_point: "lobby", outcome: "attempt"},
    {entry_point: "lobby", outcome: "success"}
  ]);
  expect(JSON.stringify(events)).not.toContain(username);
});

test("guest edits persist on their Firebase identity, ignoring stale profile keys after reload", async ({
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  await page.goto("/");
  await page
    .getByRole("textbox", {name: "Username", exact: true})
    .fill("NewGuest");
  await page.getByRole("button", {name: "Enter lobby"}).click();
  const profile = page.getByRole("button", {name: "Profile", exact: true});
  await profile.click();
  const dialog = page.getByRole("dialog", {name: "Profile"});
  const field = dialog.getByLabel("Username", {exact: true});
  await field.fill("EditedGuest");
  await dialog.getByRole("button", {name: "Save", exact: true}).click();
  await expect(dialog).toHaveCount(0);
  await page.evaluate(() => {
    localStorage.setItem("user", "AnotherAccount");
    sessionStorage.setItem("objUser", "{bad-data");
    sessionStorage.setItem("userKey", "StaleKey");
  });
  await page.reload();
  await profile.click();
  await expect(field).toHaveValue("EditedGuest");
  expect(
    await page.evaluate(() => [
      localStorage.getItem("user"),
      sessionStorage.getItem("objUser"),
      sessionStorage.getItem("userKey")
    ])
  ).toEqual([null, null, null]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", {name: "Log out", exact: true}).click();
  await expect(
    page.getByRole("textbox", {name: "Username", exact: true})
  ).toHaveValue("");
});

test("unavailable browser preferences do not block guest sign-in and sign-out", async ({
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.name));
  await page.addInitScript(() => {
    const blocked = new Set([
      "user",
      "theme",
      "customColor",
      "feedbackGiven",
      "userKey",
      "objUser",
      "pending-credential",
      "newStyle"
    ]);
    for (const method of ["getItem", "removeItem", "setItem"] as const) {
      const original = Storage.prototype[method];
      Object.defineProperty(Storage.prototype, method, {
        value: function (key: string, ...args: string[]) {
          if (blocked.has(key))
            throw new DOMException("Storage unavailable", "SecurityError");
          return Reflect.apply(original, this, [key, ...args]);
        }
      });
    }
  });
  await page.goto("/");
  await page
    .getByRole("textbox", {name: "Username", exact: true})
    .fill("NoStorage");
  const enter = page.getByRole("button", {name: "Enter lobby"});
  await enter.click();
  await page.getByRole("button", {name: "Log out", exact: true}).click();
  await expect(enter).toBeEnabled();
  expect(errors).toEqual([]);
});

test("a direct solo test waits for an invitation to the lobby before loading player data", async ({
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  await observeAnalytics(page);
  const connections: string[] = [];
  const record = (url: string) => {
    const {port} = new URL(url);
    if (["9000", "9099", "8080"].includes(port)) connections.push(port);
  };
  page.on("request", (request) => record(request.url()));
  page.on("websocket", (socket) => record(socket.url()));
  await page.goto("/click-speed-test");
  await page.getByTestId("click-speed-test-start").click();
  await page.getByTestId("click-speed-test-button").click();
  const challenge = page.getByTestId("click-speed-test-challenge");
  await expect(challenge).toBeVisible({timeout: 10000});
  expect(connections).toEqual([]);
  await challenge.click();
  await expect(page.getByRole("button", {name: "Enter lobby"})).toBeEnabled();
  await expect
    .poll(async () => (await readAnalytics(page)).map((event) => event.name))
    .toEqual([
      "page_view",
      "click_speed_test_view",
      "click_speed_test_start",
      "click_speed_test_complete",
      "click_speed_test_challenge_click",
      "page_view",
      "click_speed_test_lobby_view"
    ]);
  await page
    .getByRole("textbox", {name: "Username", exact: true})
    .fill("SoloPlayer");
  await page.getByRole("button", {name: "Enter lobby"}).click();
  await expect(
    page.getByRole("button", {name: "Create game", exact: true})
  ).toBeEnabled();
  expect(connections).toContain("9099");
});

test("the missing-page pointer pauses and resumes with reduced motion", async ({
  page
}) => {
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.goto("/no-such-game");
  const pointer = page.locator(".missing-page-pointer");
  await expect(pointer).toBeAttached();
  await expect(pointer).toBeHidden();
  await page.emulateMedia({reducedMotion: "no-preference"});
  await expect(pointer).toBeVisible();
  await expect(pointer).toHaveCSS("animation-name", "missing-page-move");
  await page.emulateMedia({reducedMotion: "reduce"});
  await expect(pointer).toHaveCSS("animation-name", "none");
  await expect(pointer).toBeHidden();
});

test("a visitor can type before hydration without losing the name or putting it in the URL", async ({
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/_next/**/*.js*", async (route) => {
    await hold;
    await route.continue();
  });
  const field = page.getByRole("textbox", {name: "Username", exact: true});
  const submit = page.getByRole("button", {name: "Enter lobby", exact: true});
  try {
    await page.goto("/", {waitUntil: "commit"});
    await field.fill("EarlyPilot");
    await expect(submit).toBeDisabled();
    await field.press("Enter");
    await expect(page).toHaveURL(new URL("/", baseURL).href);
  } finally {
    release();
  }
  await expect(submit).toBeEnabled({timeout: 20000});
  await expect(field).toHaveValue("EarlyPilot");
  await field.press("Enter");
  await expect(
    page.getByRole("button", {name: "Create game", exact: true})
  ).toBeEnabled();
  await page.getByRole("button", {name: "Profile", exact: true}).click();
  await expect(
    page.getByRole("dialog").getByLabel("Username", {exact: true})
  ).toHaveValue("EarlyPilot");
  expect(page.url()).not.toContain("EarlyPilot");
});
