import {prepareSocketTest} from "./auth.utils";
import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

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
      source.onMessage((frame) => {
        if (paused && typeof frame === "string" && frame.startsWith("{")) {
          const packet = JSON.parse(frame) as {
            t?: string;
            d?: {a?: string; b?: {p?: string; d?: unknown}};
          };
          const path = packet.d?.b?.p ?? "";
          const payload = packet.d?.b?.d;
          const match =
            kind === "result"
              ? packet.d?.a === "p" && /\/results\/[^/]+$/.test(path)
              : path.endsWith("/status") &&
                payload === (kind === "end" ? "ended" : "signal");
          if (packet.t === "d" && path.includes("/reactionRounds/") && match) {
            pending.push(() => destination.send(frame));
            return;
          }
        }
        destination.send(frame);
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
  await delayed.wait();
  await expect(
    guest.getByRole("button", {name: "Stay ready..."})
  ).toBeDisabled();
  await guest.keyboard.press("Space");
  await hostPage.page.getByRole("button", {name: "Click!"}).click();
  await guest.waitForTimeout(300);
  const beforeConfirmation = await guest.evaluate(() => Date.now());
  delayed.resume();
  await expect(guest.getByRole("button", {name: "Click!"})).toBeEnabled();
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
  await expect
    .poll(() => hostPage.getRoomHistory(id))
    .toMatchObject({gamesPlayed: [{validReactions: 2}]});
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
  await expect
    .poll(() => hostPage.getRoomHistory(id))
    .toMatchObject({gamesPlayed: [{validReactions: 0, noReactions: 2}]});
});
