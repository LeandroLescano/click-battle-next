import {Page, expect} from "@playwright/test";

export const restrictToLocalEmulators = async (
  page: Page,
  baseURL: string | undefined
) => {
  const local = (url: URL) =>
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!baseURL || !local(new URL(baseURL)))
    throw new Error("Player tests require local Firebase emulators.");
  // Even a local production build can point at real authentication services.
  await page.route(
    (url) => !local(url),
    (route) => route.abort()
  );
};

const loginAsGuest = async (page: Page, name: string) => {
  await page.goto("/", {waitUntil: "domcontentloaded"});

  const guestLogin = page.getByRole("button", {
    name: /Login as guest|Ingresar como invitado/i
  });

  if (await guestLogin.isVisible()) {
    await guestLogin.click();
  }

  const usernameInput = page.locator('input[placeholder="Username"]').last();
  await usernameInput.waitFor({state: "visible", timeout: 5000});
  await usernameInput.fill(name);
  await page.getByRole("button", {name: /Choose|Elegir/i}).click();
  // The footer can be visible behind the login dialog before Firebase has
  // saved a display name. Wait for the actual local session to be ready.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("user")))
    .toBe(name);
  await expect(page.getByPlaceholder("Username", {exact: true})).toBeHidden();
  await expect(
    page.getByRole("button", {name: "Create game", exact: true})
  ).toBeEnabled();
};

export const authenticate = async (
  page: Page,
  type: "user" | "host",
  baseURL: string | undefined
) => {
  await restrictToLocalEmulators(page, baseURL);
  await loginAsGuest(page, type === "host" ? "guesthost1" : "guestuser1");
};
