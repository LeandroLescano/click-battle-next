import {test as setup, expect} from "@playwright/test";

import {authenticate} from "./auth.utils";

for (const role of ["host", "user"] as const) {
  setup(`authenticate as guest ${role}`, async ({page, baseURL}) => {
    const [response] = await Promise.all([
      page.waitForResponse(/:9099\/identitytoolkit\.googleapis\.com\//),
      authenticate(page, role, baseURL)
    ]);
    expect(response.ok()).toBeTruthy();
    // Fresh browser contexts keep participants independent. Verify that the
    // SDK restores each guest instead of exporting every IndexedDB store.
    await page.reload();
    await expect(page.getByRole("button", {name: "Create game"})).toBeEnabled();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("user")))
      .toBe(role === "host" ? "guesthost1" : "guestuser1");
  });
}
