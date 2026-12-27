import {prepareSocketTest, restrictToLocalEmulators} from "./auth.utils";
import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

// Route only the local emulator. Forward every packet and close both ends
// of one real connection to exercise the SDK's automatic reconnection.
async function monitor(page: Page) {
  let close: (() => Promise<void>) | undefined;
  let paused: Promise<void> | undefined;
  let registrations = 0,
    clears = 0;
  await prepareSocketTest(page);
  await page.routeWebSocket(
    (url) =>
      ["127.0.0.1", "localhost"].includes(url.hostname) && url.port === "9000",
    async (client) => {
      if (paused) await paused;
      const server = client.connectToServer();
      close = async () => {
        await Promise.all([client.close(), server.close()]);
      };
      client.onMessage((frame) => {
        if (typeof frame === "string" && frame.startsWith("{")) {
          const {d} = JSON.parse(frame) as {
            d?: {a?: string; b?: {p?: string; d?: unknown}};
          };
          const path = d?.b?.p || "";
          if (
            d?.a === "o" &&
            /\/roomHostDisconnects\/|\/listUsers\//.test(path)
          )
            registrations++;
          if (
            d?.a === "p" &&
            d.b?.d === null &&
            path.startsWith("/roomHostDisconnects/")
          )
            clears++;
        }
        server.send(frame);
      });
    }
  );
  await page.reload();
  return {
    close: async () => {
      if (!close) throw Error("No realtime connection");
      await close();
    },
    pauseNext: () => {
      let resume!: () => void;
      paused = new Promise<void>((resolve) => {
        resume = resolve;
      });
      return resume;
    },
    registered: () => registrations,
    clears: () => clears
  };
}

// A lobby click starts navigation. Wait for the guest to reach this exact
// room before checking the update delivered to a different browser.
async function confirmGuestRoom(guest: Page, id: string) {
  await expect(guest).toHaveURL((url) => url.pathname === "/game/" + id, {
    timeout: 15000
  });
  await expect(guest.locator(".opponent-row.local")).toHaveCount(1, {
    timeout: 12000
  });
}

test("a player update does not clear a nonexistent host signal", async ({
  hostPage,
  userPage
}) => {
  const socket = await monitor(hostPage.page);
  const name = "traffic-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  await expect.poll(socket.registered).toBeGreaterThan(0);
  const previous = socket.clears();
  await userPage.openRoomByName(name);
  await confirmGuestRoom(userPage.page, id);
  await expect(hostPage.page.getByText("Players (2/2)")).toBeVisible();
  expect(socket.clears()).toBe(previous);
  await hostPage.removeRoom(id);
});

test("a host reconnects and the next disconnect still starts the grace period", async ({
  hostPage
}) => {
  const socket = await monitor(hostPage.page);
  const id = await hostPage.createRoom({});
  const lease = await hostPage.getHostLease(id);
  if (!lease) throw Error("Missing lease");
  await expect.poll(socket.registered).toBeGreaterThan(0);
  const count = socket.registered();
  await socket.close();
  await expect.poll(socket.registered, {timeout: 12000}).toBeGreaterThan(count);
  await expect
    .poll(() => hostPage.getDisconnectSignal(id, lease.sessionId))
    .toBeNull();
  await hostPage.closeAndWaitForDisconnect(id, lease.sessionId);
  await hostPage.removeRoom(id);
});

test("a guest recovers the seat after a network loss without counting another join", async ({
  hostPage,
  userPage
}) => {
  const guest = userPage.page;
  const socket = await monitor(guest);
  const name = "return-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  await observeAnalytics(guest);
  await userPage.openRoomByName(name);
  await confirmGuestRoom(userPage.page, id);
  await expect(hostPage.page.getByText("Players (2/2)")).toBeVisible();
  await expect.poll(socket.registered).toBeGreaterThan(0);
  const count = socket.registered();
  await socket.close();
  await expect.poll(socket.registered, {timeout: 12000}).toBeGreaterThan(count);
  await expect(hostPage.page.getByText("Players (2/2)")).toBeVisible();
  await expect(guest.locator(".opponent-row.local")).toHaveCount(1);
  expect(
    (await readAnalytics(guest)).filter((e) => e.name === "room_joined")
  ).toHaveLength(1);
  await guest.close();
  await expect(hostPage.page.getByText("Players (1/2)")).toBeVisible();
  await hostPage.removeRoom(id);
});

test("opening a second tab transfers the lease once and retires the old host", async ({
  hostPage,
  baseURL
}) => {
  const first = hostPage.page;
  const id = await hostPage.createRoom({});
  const previous = await hostPage.getHostLease(id);
  const second = await first.context().newPage();
  await restrictToLocalEmulators(second, baseURL);
  try {
    await second.goto("/game/" + id);
    await expect(
      second.getByRole("button", {name: "Settings", exact: true})
    ).toBeVisible();
    await expect(first).toHaveURL(/\/$/);
    const active = await hostPage.getHostLease(id);
    expect(active?.sessionId).not.toEqual(previous?.sessionId);
    expect(active?.ownerId).toEqual(previous?.ownerId);
    await expect(second.getByRole("button", {name: "Start!"})).toBeDisabled();
    await expect
      .poll(async () => (await hostPage.getHostLease(id))?.sessionId)
      .toBe(active?.sessionId);
  } finally {
    await second.close();
    await hostPage.removeRoom(id);
  }
});

test("a changed password during a disconnect prevents automatic re-entry", async ({
  hostPage,
  userPage
}) => {
  const guest = userPage.page;
  const socket = await monitor(guest);
  const name = "changed-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  await userPage.openRoomByName(name);
  await confirmGuestRoom(userPage.page, id);
  const host = hostPage.page;
  await expect(host.getByText("Players (2/2)")).toBeVisible();
  await expect.poll(socket.registered).toBeGreaterThan(0);
  const resume = socket.pauseNext();
  try {
    await socket.close();
    await expect(host.getByText("Players (1/2)")).toBeVisible();
    const current = await hostPage.getRoom(id);
    if (!current) throw Error("Room missing");
    await hostPage.setRawRoom(id, {
      ...current,
      settings: {...current.settings, password: "different"}
    });
  } finally {
    resume();
  }
  await expect(
    guest.getByRole("dialog", {name: /couldn't join the room/i})
  ).toBeVisible({
    timeout: 15000
  });
  const after = await hostPage.getRoom(id);
  expect(Object.keys(after?.listUsers ?? {})).toHaveLength(1);
  await hostPage.removeRoom(id);
});
