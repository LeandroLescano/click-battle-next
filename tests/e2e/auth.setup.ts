import {test as setup, expect} from "@playwright/test";

import {authenticate} from "./auth.utils";

for (const role of ["host", "user"] as const) {
  setup(`authenticate as guest ${role}`, async ({page, baseURL}) => {
    const localServices = new Set<string>();
    const record = (raw: string) => {
      const {hostname, port} = new URL(raw);
      if (
        ["localhost", "127.0.0.1", "[::1]"].includes(hostname) &&
        ["9099", "8080", "9000"].includes(port)
      )
        localServices.add(port);
    };
    page.on("request", (req) => record(req.url()));
    page.on("websocket", (socket) => record(socket.url()));
    const [response] = await Promise.all([
      page.waitForResponse(/:9099\/identitytoolkit\.googleapis\.com\//),
      authenticate(page, role, baseURL)
    ]);
    expect(response.ok()).toBeTruthy();
    await expect
      .poll(() => [...localServices].sort(), {
        message:
          "Firebase Auth, Firestore and Realtime Database must all use local emulators",
        timeout: 12000
      })
      .toEqual(["8080", "9000", "9099"]);
    // Fresh browser contexts keep participants independent. Verify that the
    // SDK restores each guest instead of exporting every IndexedDB store.
    await page.reload();
    await expect(page.getByRole("button", {name: "Create game"})).toBeEnabled();
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("button", {name: "Profile", exact: true}).click();
    await expect(
      page
        .getByRole("dialog", {name: "Profile"})
        .getByLabel("Username", {exact: true})
    ).toHaveValue(role === "host" ? "guesthost1" : "guestuser1");
    expect(await page.evaluate(() => localStorage.getItem("user"))).toBeNull();
  });
}
