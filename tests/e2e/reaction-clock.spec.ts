import {prepareSocketTest} from "./auth.utils";
import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";
import {inspectDatabaseMessages} from "./realtime-messages";

// Delay only one type of packet in the local Realtime Database emulator.
// The app, both clients, transactions and security rules run unchanged.
async function delayPacket(page: Page, kind: "signal" | "result" | "end") {
  let paused = true;
  const pending: Array<() => void> = [];
  await prepareSocketTest(page);
  await page.routeWebSocket(
    (url) =>
      ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "9000",
    (client) => {
      const server = client.connectToServer();
      const source = kind === "signal" ? server : client;
      const destination = kind === "signal" ? client : server;
      inspectDatabaseMessages(source, destination, (packet, forward) => {
        if (paused) {
          const path = packet.d?.b?.p ?? "";
          const payload = packet.d?.b?.d;
          const match =
            kind === "result"
              ? packet.d?.a === "p" && /\/results\/[^/]+$/.test(path)
              : path.endsWith("/status") &&
                payload === (kind === "end" ? "ended" : "signal");
          if (packet.t === "d" && path.includes("/reactionRounds/") && match) {
            pending.push(forward);
            return;
          }
        }
        forward();
      });
    }
  );
  await page.reload();
  return {
    wait: () =>
      expect
        .poll(() => pending.length, {timeout: 8000, intervals: [20, 50, 80]})
        .toBeGreaterThan(0),
    resume() {
      paused = false;
      pending.splice(0).forEach((send) => send());
    }
  };
}

test("reaction time starts when the confirmed signal becomes actionable", async ({
  hostPage,
  userPage
}) => {
  const guest = userPage.page;
  const delayed = await delayPacket(guest, "signal");
  const roomName = "signal-" + Date.now();
  const id = await hostPage.createRoom({gameMode: "reaction", roomName});
  await userPage.openRoomByName(roomName);
  await hostPage.page
    .getByRole("button", {name: "Start reaction round"})
    .click();
  const target = guest.getByRole("button", {name: "Stay ready..."});
  await expect(target).toBeEnabled();
  await target.hover();
  await expect(target).toHaveCSS("cursor", "pointer");
  await delayed.wait();
  await expect(target).toBeDisabled();
  // Confirming the signal must not give away its timing via a cursor flash.
  expect(await target.evaluate((el) => getComputedStyle(el).cursor)).toBe(
    "pointer"
  );
  await guest.keyboard.press("Space");
  // Keep the guest delay independent of host input latency.
  await guest.waitForTimeout(300);
  const beforeConfirmation = await guest.evaluate(() => Date.now());
  delayed.resume();
  const signal = guest.getByRole("button", {name: "Click!"});
  await expect(signal).toBeEnabled();
  await expect(signal).toHaveCSS("cursor", "pointer");
  await guest.waitForTimeout(120);
  await guest.keyboard.press("Space");
  await expect(guest.getByText(/Your reaction was .* - key/i)).toBeVisible({
    timeout: 7000
  });
  const room = await hostPage.getRoom(id);
  const round = room?.reactionRounds?.[room.reactionCurrentRoundId!];
  const guestResult = Object.values(round?.results ?? {}).find(
    (r) => r.inputType === "key"
  );
  expect(guestResult?.status).toBe("valid");
  expect(guestResult?.signalShownAt).toBeGreaterThanOrEqual(beforeConfirmation);
  expect(guestResult?.reactionMs).toBeLessThanOrEqual(
    guestResult!.clickedAt! - beforeConfirmation + 20
  );
});

test("reaction submitted in time can arrive just after the window and is counted once", async ({
  hostPage,
  userPage
}) => {
  const host = hostPage.page;
  const guest = userPage.page;
  const delayed = await delayPacket(guest, "result");
  await observeAnalytics(host);
  const roomName = "flight-" + Date.now();
  const id = await hostPage.createRoom({gameMode: "reaction", roomName});
  await userPage.openRoomByName(roomName);
  await host.getByRole("button", {name: "Start reaction round"}).click();
  await expect(guest.getByRole("button", {name: "Click!"})).toBeEnabled({
    timeout: 7000
  });
  await guest.waitForTimeout(120);
  await guest.keyboard.press("Space");
  await delayed.wait();
  await host.getByRole("button", {name: "Click!"}).click();
  const room = await hostPage.getRoom(id);
  const round = room!.reactionRounds![room!.reactionCurrentRoundId!];
  const deadline = round.signalAt! + round.windowMs;
  await guest.waitForTimeout(Math.max(0, deadline + 100 - Date.now()));
  delayed.resume();
  await expect(guest.getByText(/Your reaction was .* - key/i)).toBeVisible({
    timeout: 7000
  });
  await hostPage.expectRoomHistory(id, {gamesPlayed: [{validReactions: 2}]});
  const events = (await readAnalytics(host)).filter(
    (event) => event.name === "game_finish"
  );
  expect(events).toMatchObject([{params: {validReactions: 2}}]);
});

test("reaction expires on both clients even if the end confirmation is delayed", async ({
  hostPage,
  userPage
}) => {
  const host = hostPage.page;
  const guest = userPage.page;
  const delayed = await delayPacket(host, "end");
  await observeAnalytics(host);
  const roomName = "closing-" + Date.now();
  const id = await hostPage.createRoom({gameMode: "reaction", roomName});
  await userPage.openRoomByName(roomName);
  await host.getByRole("button", {name: "Start reaction round"}).click();
  await expect(guest.getByRole("button", {name: "Click!"})).toBeEnabled({
    timeout: 7000
  });
  await delayed.wait();
  for (const page of [guest, host]) {
    await expect(
      page.getByRole("button", {name: "No reaction this round"})
    ).toBeDisabled({timeout: 1500});
    await page.keyboard.press("Space");
    await expect(
      page.getByText("Unable to save your reaction. Try again.")
    ).toBeHidden();
  }
  expect(
    (await readAnalytics(host)).some((event) => event.name === "game_finish")
  ).toBe(false);
  delayed.resume();
  await expect(host.getByRole("button", {name: "Rematch"})).toBeEnabled();
  await hostPage.expectRoomHistory(id, {
    gamesPlayed: [{validReactions: 0, noReactions: 2}]
  });
});

for (const [role, delta] of [
  ["host", -3000],
  ["host", 3000],
  ["guest", -3000],
  ["guest", 3000]
] as const) {
  test(`reaction keeps both players in sync if the ${role} clock changes by ${delta} ms`, async ({
    hostPage,
    userPage
  }) => {
    const host = hostPage.page;
    const guest = userPage.page;
    const roomName = "Clock" + Date.now().toString().slice(-6);
    const id = await hostPage.createRoom({gameMode: "reaction", roomName});
    await userPage.openRoomByName(roomName);
    const start = host.getByRole("button", {name: "Start reaction round"});
    await expect(start).toBeEnabled();
    await expect(guest.getByText("Players (2/2)")).toBeVisible({
      timeout: 12500
    });
    // Only alter the wall clock on one client after the database connected.
    await (role === "host" ? host : guest).evaluate((change) => {
      const wall = Date.now.bind(Date);
      Date.now = () => wall() + change;
    }, delta);
    await start.click();
    await Promise.all(
      [host, guest].map(async (player) => {
        await expect(
          player.getByRole("button", {name: "Click!", exact: true})
        ).toBeVisible({timeout: 9400});
        // Wait beyond the normal minimum reaction before answering.
        await player.waitForTimeout(160);
        await player.keyboard.press("Space");
      })
    );
    await hostPage.expectRoomHistory(id, {
      roundsPlayed: 1,
      gamesPlayed: [{validReactions: 2}]
    });
  });
}
