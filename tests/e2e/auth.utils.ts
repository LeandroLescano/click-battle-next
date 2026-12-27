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
  await page.routeWebSocket(
    (url) => !local(url),
    (socket) => socket.close()
  );
  await page.route(
    (url) => !local(url),
    (route) => route.abort()
  );
};

const loginAsGuest = async (page: Page, name: string) => {
  await page.goto("/", {waitUntil: "domcontentloaded"});

  const input = page.getByRole("textbox", {name: "Username", exact: true});
  await input.fill(name);
  await page.getByRole("button", {name: "Enter lobby", exact: true}).click();
  await expect(
    page.getByRole("textbox", {name: "Username", exact: true})
  ).toBeHidden();
  await expect(
    page.getByRole("button", {name: "Create game", exact: true})
  ).toBeEnabled({timeout: 15000});
};

export const authenticate = async (
  page: Page,
  type: "user" | "host",
  baseURL: string | undefined
) => {
  await restrictToLocalEmulators(page, baseURL);
  await loginAsGuest(page, type === "host" ? "guesthost1" : "guestuser1");
};

// These tests delay individual RTDB WebSocket frames. The SDK writes this
// marker before opening a socket and clears it once the connection is healthy.
// Reloading sooner can send the very next write over HTTP long polling instead.
// Limit the reset to the isolated local test page before its next navigation.
export async function prepareSocketTest(page: Page) {
  await page.addInitScript(() => {
    if (
      window === window.top &&
      ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
    ) {
      localStorage.removeItem("firebase:previous_websocket_failure");
    }
  });
}
