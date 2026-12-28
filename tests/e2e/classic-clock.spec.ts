import type {Page} from "@playwright/test";

import {expect, test} from "./fixtures";

// Keep timers and the emulators on real time. Only move the wall clock
// after Firebase has delivered the first sample to a connected browser.
function changeWallClock(page: Page, byMs: number) {
  return page.evaluate((delta) => {
    const wall = Date.now.bind(Date);
    Date.now = () => wall() + delta;
    document.dispatchEvent(new Event("visibilitychange"));
  }, byMs);
}

test("a clock jump on the room list does not hide a live host", async ({
  hostPage,
  userPage
}) => {
  const name = "Clock" + Date.now().toString().slice(-6);
  const id = await hostPage.createRoom({roomName: name});
  const card = (title: string) =>
    userPage.page.getByRole("button", {name: new RegExp(title, "i")});
  await expect(card(name)).toBeVisible();
  const lease = await hostPage.getHostLease(id);
  if (!lease) throw new Error("Missing host lease");
  await changeWallClock(userPage.page, 8 * 3600 * 1000);

  // Make a fresh snapshot distinguishable from the cached one.
  const next = name + "M";
  const live = await hostPage.getRoom(id);
  expect(live?.status).toBe("lobby");
  await hostPage.setRawRoom(id, {
    ...live,
    roomName: next,
    hostLease: {...lease, lastRenewedAt: Date.now()}
  });
  await expect(card(next)).toBeVisible();
  expect((await hostPage.getHostLease(id))?.sessionId).toEqual(lease.sessionId);
});

for (const when of ["in play", "before joining"] as const) {
  test(
    "Classic keeps its deadline after opposing clock changes " + when,
    async ({hostPage, userPage}) => {
      const host = hostPage.page;
      const guest = userPage.page;
      const name = "Sync" + Date.now().toString().slice(-6);
      const id = await hostPage.createRoom({roomName: name});
      await expect(
        guest.getByRole("button", {name: new RegExp(name, "i")})
      ).toBeVisible();
      if (when === "before joining") {
        await changeWallClock(guest, 4000);
        await changeWallClock(host, -4000);
      }
      await userPage.openRoomByName(name);
      await expect(host.getByText("Players (2/2)")).toBeVisible();
      await host.getByRole("button", {name: "Start!"}).click();
      const status = async () => (await hostPage.getRoom(id))?.status;
      await expect
        .poll(status, {timeout: 10000, intervals: [125]})
        .toBe("playing");
      const started = Number((await hostPage.getRoom(id))?.startTime);
      expect(Date.now() - started).toBeGreaterThanOrEqual(2500);
      const click = (page: Page) =>
        page.getByRole("button", {name: "Click", exact: true});
      await Promise.all([click(host).click(), click(guest).click()]);
      if (when === "in play") {
        await changeWallClock(host, 4000);
        await changeWallClock(guest, -4000);
      }
      const readClock = (page: Page) =>
        page.evaluate(() =>
          Number(document.body.innerText.match(/00:(\d\d)\b/)?.[1] ?? -1)
        );
      await expect.poll(() => readClock(host)).toBeLessThanOrEqual(7);
      const [left, right] = await Promise.all([
        readClock(host),
        readClock(guest)
      ]);
      expect(left).toBeGreaterThan(0);
      expect(right).toBeGreaterThan(0);
      expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
      await expect
        .poll(status, {timeout: 16000, intervals: [150]})
        .toBe("ended");
      // Three seconds of countdown plus the ten seconds of play.
      const elapsed = Date.now() - started;
      expect(elapsed).toBeGreaterThanOrEqual(12500);
      expect(elapsed).toBeLessThan(15500);
      await expect(host.locator("#result")).toBeVisible();
      await expect(guest.locator("#result")).toBeVisible();
    }
  );
}

test("Classic rejects missing start data and input after the deadline", async ({
  hostPage,
  userPage
}) => {
  const name = "Hold" + Date.now().toString().slice(-6);
  const id = await hostPage.createRoom({roomName: name});
  await userPage.openRoomByName(name);
  await expect(hostPage.page.getByText("Players (2/2)")).toBeVisible();
  const room = await hostPage.getRoom(id);
  if (!room) throw new Error("Missing room");
  const guest = userPage.page.getByRole("button", {name: "Click", exact: true});
  await hostPage.setRawRoomAsAdmin(id, {
    ...room,
    status: "playing",
    startTime: null
  });
  await expect(guest).toBeVisible();
  await expect(guest).toBeDisabled({timeout: 2500});
  const retry = userPage.page.getByRole("button", {name: "Try again"});
  await expect(retry).toBeVisible({timeout: 7500});
  await hostPage.setRawRoomAsAdmin(id, {
    ...room,
    status: "playing",
    startTime: Date.now() - 3000
  });
  await expect(guest).toBeEnabled();
  await expect(retry).toBeHidden();
  await guest.click();
  const total = async () =>
    Object.values((await hostPage.getRoom(id))?.listUsers ?? {}).reduce(
      (sum, player) => sum + (player.clicks ?? 0),
      0
    );
  await expect.poll(total).toBe(1);
  // A delayed input can run before a background tab's next timer tick.
  // Advance only the guest's elapsed time inside this one task. The host
  // and the local database still allow clicks.
  await guest.evaluate((button) => {
    const descriptor = Object.getOwnPropertyDescriptor(performance, "now");
    const sample = performance.now.bind(performance);
    try {
      Object.defineProperty(performance, "now", {
        value: () => sample() + 15_000,
        configurable: true
      });
      (button as HTMLButtonElement).click();
      document.dispatchEvent(new Event("visibilitychange"));
    } finally {
      if (descriptor) Object.defineProperty(performance, "now", descriptor);
      else Reflect.deleteProperty(performance, "now");
    }
  });
  await expect(guest).toBeDisabled();
  await hostPage.page.getByRole("button", {name: "Click", exact: true}).click();
  await expect.poll(total).toBeGreaterThanOrEqual(2);
  expect(await total()).toBe(2);
});
