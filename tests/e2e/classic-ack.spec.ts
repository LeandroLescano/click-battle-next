import {prepareSocketTest} from "./auth.utils";
import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

// Hold only one write to the local database. This lets both browsers and
// the admin reader inspect exactly what is visible before acknowledgement.
async function delayChange(page: Page, status: "playing" | "ended" | "click") {
  let send: (() => void) | undefined;
  let ack: string | undefined;
  await prepareSocketTest(page);
  await page.routeWebSocket(
    (url) =>
      ["127.0.0.1", "localhost"].includes(url.hostname) && url.port === "9000",
    (client) => {
      const server = client.connectToServer();
      let request: number | undefined;
      client.onMessage((frame) => {
        if (!send && typeof frame === "string" && frame.startsWith("{")) {
          const {d} = JSON.parse(frame) as {
            d?: {
              a?: string;
              r?: number;
              b?: {p?: string; d?: string | {clicks?: unknown}};
            };
          };
          const path = d?.b?.p ?? "";
          const match =
            status === "click"
              ? d?.a === "m" &&
                typeof d.b?.d === "object" &&
                d.b.d?.clicks !== undefined &&
                /^\/games\/[^/]+\/listUsers\/[^/]+$/.test(path)
              : d?.a === "p" &&
                d.b?.d === status &&
                /^\/games\/[^/]+\/status$/.test(path);
          if (match && d) {
            request = d.r;
            send = () => server.send(frame);
            return;
          }
        }
        server.send(frame);
      });
      server.onMessage((frame) => {
        if (
          request !== undefined &&
          typeof frame === "string" &&
          frame.startsWith("{")
        ) {
          const {d} = JSON.parse(frame) as {d?: {r?: number; b?: {s?: string}}};
          if (d?.r === request) ack = d.b?.s;
        }
        client.send(frame);
      });
    }
  );
  await page.reload();
  return {
    held: () => Boolean(send),
    release: () => {
      if (!send) throw Error("Waiting for the status write");
      send();
    },
    ack: () => ack
  };
}

for (const transition of ["playing", "ended"] as const) {
  test(
    "Classic waits for the server before showing " + transition,
    async ({hostPage, userPage}) => {
      const host = hostPage.page;
      const guest = userPage.page;
      const hold = await delayChange(host, transition);
      const name = "wait-" + Date.now().toString(36);
      const id = await hostPage.createRoom({roomName: name});
      await userPage.openRoomByName(name);
      await host.getByRole("button", {name: "Start!"}).click();
      await expect.poll(hold.held, {timeout: 22000}).toBe(true);
      expect((await hostPage.getRoom(id))?.status).toBe(
        transition === "playing" ? "countdown" : "playing"
      );
      const click = host.getByRole("button", {name: "Click", exact: true});
      await expect(click).toBeDisabled();
      await expect(host.locator("#result")).toHaveCount(0);
      await expect(guest.locator("#result")).toHaveCount(0);
      expect(await hostPage.getRoomHistory(id)).toBeFalsy();
      hold.release();
      await expect.poll(hold.ack).toBe("ok");
      for (const page of [host, guest]) {
        if (transition === "playing")
          await expect(
            page.getByRole("button", {name: "Click", exact: true})
          ).toBeEnabled();
        else await expect(page.locator("#result")).toBeVisible();
      }
      await hostPage.removeRoom(id);
    }
  );
}

test("a delayed finish from a retired host cannot end a new countdown", async ({
  hostPage,
  userPage
}) => {
  const host = hostPage.page;
  const hold = await delayChange(host, "ended");
  await observeAnalytics(host);
  const name = "transfer-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  await userPage.openRoomByName(name);
  await host.getByRole("button", {name: "Start!"}).click();
  await expect.poll(hold.held, {timeout: 22000}).toBe(true);
  const current = await hostPage.getRoom(id);
  const lease = await hostPage.getHostLease(id);
  if (!lease || !current) throw Error("Expected active room");
  const startTime = Date.now();
  await hostPage.setRawRoomAsAdmin(id, {
    ...current,
    startTime,
    status: "countdown",
    hostLease: {
      ...lease,
      sessionId: "replacement",
      claimedAt: startTime,
      lastRenewedAt: startTime
    }
  });
  await expect(host).toHaveURL(/\/$/);
  hold.release();
  await expect.poll(hold.ack).toBeDefined();
  expect(await hostPage.getRoom(id)).toMatchObject({
    status: "countdown",
    startTime
  });
  expect(
    (await readAnalytics(host)).filter((event) => event.name === "game_finish")
  ).toEqual([]);
  expect(await hostPage.getRoomHistory(id)).toBeFalsy();
  await hostPage.removeRoom(id);
});

test("a guest click delivered before the finish is visible in both results and history", async ({
  hostPage,
  userPage
}) => {
  const host = hostPage.page;
  const guest = userPage.page;
  const finish = await delayChange(host, "ended");
  const lastClick = await delayChange(guest, "click");
  const name = "last-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  await userPage.openRoomByName(name);
  await host.getByRole("button", {name: "Start!"}).click();
  await guest
    .getByRole("button", {name: "Click", exact: true})
    .click({timeout: 9000});
  await expect.poll(lastClick.held).toBe(true);
  await expect.poll(finish.held, {timeout: 22000}).toBe(true);
  lastClick.release();
  await expect.poll(lastClick.ack).toBe("ok");
  await expect
    .poll(
      async () =>
        Object.values((await hostPage.getRoom(id))?.listUsers ?? {}).find(
          (u) => u.username === "guestuser1"
        )?.clicks
    )
    .toBe(1);
  finish.release();
  await expect.poll(finish.ack).toBe("ok");
  for (const page of [host, guest]) {
    await expect(page.locator("#result-container h2 b")).toHaveText(
      "guestuser1"
    );
  }
  await expect
    .poll(async () => (await hostPage.getRoomHistory(id))?.gamesPlayed?.[0])
    .toMatchObject({
      winnerScore: 1,
      winnerUsername: "guestuser1"
    });
  await hostPage.removeRoom(id);
});

test("a click delivered after the finish cannot change the recorded tie", async ({
  hostPage,
  userPage
}) => {
  const host = hostPage.page;
  const guest = userPage.page;
  const lastClick = await delayChange(guest, "click");
  const name = "closed-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  await userPage.openRoomByName(name);
  await host.getByRole("button", {name: "Start!"}).click();
  await guest
    .getByRole("button", {name: "Click", exact: true})
    .click({timeout: 9000});
  await expect.poll(lastClick.held).toBe(true);
  await expect(host.getByText("Tie broken by player ID")).toBeVisible({
    timeout: 22000
  });
  const winner = (
    await host.locator("#result-container h2 b").innerText()
  ).trim();
  lastClick.release();
  await expect.poll(lastClick.ack).toBe("permission_denied");
  await expect(guest.getByText("Tie broken by player ID")).toBeVisible();
  await expect(guest.locator("#result-container h2 b")).toHaveText(winner);
  await expect
    .poll(async () => (await hostPage.getRoomHistory(id))?.gamesPlayed?.[0])
    .toMatchObject({
      winnerScore: 0,
      winnerUsername: winner
    });
  await host.getByRole("button", {name: "Rematch"}).click();
  await expect(
    guest.getByRole("button", {name: "Click", exact: true})
  ).toBeEnabled({timeout: 8000});
  expect(
    Object.values((await hostPage.getRoom(id))?.listUsers ?? {}).map(
      (user) => user.clicks
    )
  ).toEqual([0, 0]);
  await hostPage.removeRoom(id);
});
