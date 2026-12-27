import jsQR from "jsqr";

import {restrictToLocalEmulators} from "./auth.utils";
import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

const panel = (page: Page) => page.getByTestId("room-invite-prompt");
const show = (page: Page) =>
  panel(page).getByRole("button", {name: "Show QR code"});
const qrEvents = async (page: Page, event = "invite_result") =>
  (await readAnalytics(page))
    .filter((e) => e.name === event)
    .map((e) => e.params);

async function decode(page: Page) {
  const code = panel(page).getByRole("img", {name: "QR code for this room"});
  await expect(code).toBeInViewport({ratio: 0.99});
  // The encoder paints after the canvas mounts. Its quiet zone starts
  // transparent and turns opaque white in the same pass as the modules.
  await expect
    .poll(() =>
      code.evaluate(
        (el: HTMLCanvasElement) =>
          el.getContext("2d")?.getImageData(0, 0, 1, 1).data[3]
      )
    )
    .toBe(255);
  const image = await code.evaluate((el: HTMLCanvasElement) => ({
    width: el.width,
    height: el.height,
    pixels: Array.from(
      el.getContext("2d")!.getImageData(0, 0, el.width, el.height).data
    )
  }));
  return jsQR(new Uint8ClampedArray(image.pixels), image.width, image.height)
    ?.data;
}

for (const locked of [false, true]) {
  test(
    "a second player can scan the " +
      (locked ? "locked Reaction" : "open Classic") +
      " room from real pixels",
    async ({hostPage, userPage}) => {
      const host = hostPage.page;
      const guest = userPage.page;
      const errors: string[] = [];
      for (const page of [host, guest]) {
        page.on("pageerror", (err) => errors.push(err.name));
        await observeAnalytics(page);
      }
      const gameMode = locked ? "reaction" : "classic-speed";
      const password = locked ? "Room-Secret" : undefined;
      const name = "Scan-" + Date.now();
      const id = await hostPage.createRoom({
        roomName: name,
        gameMode,
        password,
        keepInvitePrompt: true
      });
      try {
        await host.setViewportSize(
          locked ? {width: 844, height: 390} : {width: 320, height: 568}
        );
        await host.emulateMedia({colorScheme: locked ? "dark" : "light"});
        await expect(panel(host)).toBeVisible();
        await expect(panel(host).locator("canvas")).toHaveCount(0);
        expect(await qrEvents(host)).toEqual([]);
        await show(host).click();
        await expect(
          panel(host).getByRole("heading", {name: "Scan to join", level: 1})
        ).toBeFocused();
        await expect
          .poll(() => qrEvents(host))
          .toMatchObject([
            {
              method: "qr",
              outcome: "shown",
              withPassword: Number(locked),
              gameMode
            }
          ]);
        const address = await decode(host);
        const origin = new URL(host.url()).origin;
        expect(address).toBe(origin + "/game/" + id + "?via=qr");
        expect(
          await host.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth
          )
        ).toBe(true);
        if (locked) {
          await host.setViewportSize({width: 568, height: 320});
          await host.evaluate(() => document.fonts.ready.then(() => true));
          await expect
            .poll(() =>
              panel(host).evaluate((el) => {
                const viewport = el.parentElement!;
                return viewport.scrollHeight - viewport.clientHeight;
              })
            )
            .toBeLessThanOrEqual(1);
          await expect(
            panel(host).getByRole("button", {name: "Back to invitation"})
          ).toBeInViewport({ratio: 0.99});
        }
        await guest.goto(address!);
        if (locked) {
          const field = guest.locator("#swal2-input");
          await expect(field).toBeVisible();
          expect(await qrEvents(guest, "room_joined")).toEqual([]);
          await expect(panel(host)).toBeVisible();
          await field.fill(password!);
          await guest.getByRole("button", {name: "Enter", exact: true}).click();
        }
        await expect
          .poll(() => qrEvents(guest, "room_joined"))
          .toMatchObject([
            {method: "qr", viaInvite: 1, withPassword: Number(locked), gameMode}
          ]);
        await expect(guest).toHaveURL(origin + "/game/" + id);
        await expect(panel(host)).toHaveCount(0);
        for (const page of [host, guest]) {
          await expect(
            page.getByRole("button", {name: "Show QR code"})
          ).toHaveCount(0);
          const data = JSON.stringify(await readAnalytics(page));
          for (const value of [id, name, "Room-Secret", "via=qr"])
            expect(data).not.toContain(value);
        }
        expect(
          Object.keys((await hostPage.getRoom(id))!.listUsers)
        ).toHaveLength(2);
        expect(errors).toEqual([]);
      } finally {
        await hostPage.removeRoom(id);
        await hostPage.removeDisconnectSignals(id);
      }
    }
  );
}

test("the host can use the keyboard to dismiss, reopen and switch back to settings", async ({
  hostPage
}) => {
  const {page} = hostPage;
  const id = await hostPage.createRoom({keepInvitePrompt: true});
  try {
    await show(page).press("Enter");
    await expect(panel(page).locator("canvas")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    const button = page.getByRole("button", {name: "Show QR code"});
    await button.press("Space");
    await expect(panel(page).locator("canvas")).toBeVisible();
    await panel(page).getByRole("button", {name: "Back to invitation"}).click();
    await expect(
      panel(page).getByRole("heading", {name: /Invite a friend/, level: 1})
    ).toBeFocused();
    await panel(page).getByRole("button", {name: "Room settings"}).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(
      page.getByRole("button", {name: "Save settings"})
    ).toBeVisible();
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});

test("a failed QR load leaves the link available and can be retried", async ({
  hostPage
}) => {
  const {page} = hostPage;
  await observeAnalytics(page);
  const id = await hostPage.createRoom({keepInvitePrompt: true});
  try {
    await expect(panel(page)).toBeVisible();
    // The Next dev server gives a stable module name to this async chunk.
    const chunk = /\/_next\/static\/chunks\/[^?]*qrcode[^?]*\.js/i;
    await page.route(chunk, (route) => route.abort("failed"));
    await show(page).click();
    await expect(panel(page).getByRole("alert")).toHaveText(/Could not load/);
    await expect(
      panel(page).getByRole("button", {name: "Share a link"})
    ).toBeEnabled();
    await page.unroute(chunk);
    await panel(page).getByRole("button", {name: "Try again"}).click();
    expect(await decode(page)).toContain(id);
    await expect
      .poll(() => qrEvents(page))
      .toMatchObject([
        {method: "qr", outcome: "failed"},
        {method: "qr", outcome: "shown"}
      ]);
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});

test("a first-time visitor can decline a locked invitation without being counted as a join", async ({
  hostPage,
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  await observeAnalytics(page);
  const host = hostPage.page;
  const id = await hostPage.createRoom({
    password: "Invitation",
    keepInvitePrompt: true
  });
  try {
    await show(host).click();
    const address = await decode(host);
    expect(address).toBeTruthy();
    await page.goto(address!);
    await page
      .getByRole("textbox", {name: "Username", exact: true})
      .fill("FirstGuest");
    await page.getByRole("button", {name: "Join room", exact: true}).click();
    await expect(page.getByText("Enter the password")).toBeVisible();
    await page.getByRole("button", {name: "Cancel", exact: true}).click();
    await expect(page).toHaveURL(new URL("/", address!).href);
    await expect(
      page.getByRole("button", {name: "Create game", exact: true})
    ).toBeEnabled();
    await expect(panel(host)).toBeVisible();
    expect(Object.keys((await hostPage.getRoom(id))!.listUsers)).toHaveLength(
      1
    );
    expect(await qrEvents(page, "room_joined")).toEqual([]);
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});
