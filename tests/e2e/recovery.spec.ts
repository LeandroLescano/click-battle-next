import {prepareSocketTest, restrictToLocalEmulators} from "./auth.utils";
import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";
import {startAndClickRapidly} from "./rapid-clicks";
import {inspectDatabaseMessages} from "./realtime-messages";

// Simulate a cancelled subscription or a rejected write on this page only.
// Never replace the shared emulator's rules or affect another player.
async function denyRequest(
  page: Page,
  verb: "q" | "p" | "m",
  target: RegExp,
  status?: string,
  stillBlocked?: (denied: number) => boolean
) {
  let count = 0;
  await prepareSocketTest(page);
  await page.routeWebSocket(
    (url) =>
      ["127.0.0.1", "localhost"].includes(url.hostname) && url.port === "9000",
    (client) => {
      const server = client.connectToServer();
      inspectDatabaseMessages(client, server, (packet, forward) => {
        if (stillBlocked ? stillBlocked(count) : count === 0) {
          const request = packet.d;
          if (
            packet.t === "d" &&
            request?.a === verb &&
            request.b?.p &&
            target.test(request.b.p) &&
            (!status ||
              request.b.d === status ||
              (verb === "m" &&
                (request.b.d as {status?: string})?.status === status))
          ) {
            count++;
            client.send(
              JSON.stringify({
                t: "d",
                d: {
                  r: request.r,
                  b: {s: "permission_denied", d: "Test cancellation"}
                }
              })
            );
            return;
          }
        }
        forward();
      });
    }
  );
  return Object.assign(() => count > 0, {count: () => count});
}

test("a cancelled room list offers a retry instead of pretending there are no rooms", async ({
  hostPage,
  userPage
}) => {
  const page = userPage.page;
  const name = "recover-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  // The server clock can refresh subscriptions on first connection.
  let blockList = true;
  const denied = await denyRequest(
    page,
    "q",
    /^\/games\/?$/,
    undefined,
    () => blockList
  );
  await page.reload();
  await expect.poll(denied).toBe(true);
  const alert = page
    .getByRole("alert")
    .filter({hasText: "Couldn’t load rooms"});
  await expect(alert).toBeVisible();
  await expect(
    page.getByText("There are no open rooms right now.", {exact: false})
  ).toBeHidden();
  blockList = false;
  await alert.getByRole("button", {name: "Try again"}).click();
  await expect(
    page.getByRole("button", {name: new RegExp(name)})
  ).toBeVisible();
  await expect(alert).toBeHidden();
  await hostPage.removeRoom(id);
});

test("a slow initial room connection recovers without a reload or a second join", async ({
  hostPage,
  userPage
}) => {
  const page = userPage.page;
  const name = "pending-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  const later: Array<() => void> = [];
  let pause = true;
  await prepareSocketTest(page);
  await page.routeWebSocket(
    (url) =>
      ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "9000",
    (client) => {
      const server = client.connectToServer();
      inspectDatabaseMessages(client, server, (packet, forward) => {
        if (pause) {
          const path = packet.d?.b?.p;
          if (
            packet.t === "d" &&
            packet.d?.a === "q" &&
            (path === "/games/" + id || path === "/games/" + id + "/")
          ) {
            later.push(forward);
            return;
          }
        }
        forward();
      });
    }
  );
  await page.goto("/game/" + id);
  await expect.poll(() => later.length, {timeout: 10000}).toBeGreaterThan(0);
  const stalled = page.getByRole("heading", {
    name: "Still connecting to the room. You can wait or try again."
  });
  await expect(stalled).toBeVisible({timeout: 18000});
  await expect(page.getByRole("button", {name: "Try again"})).toBeEnabled();
  await expect(page.getByRole("link", {name: "Back to home"})).toHaveAttribute(
    "href",
    "/"
  );
  pause = false;
  later.forEach((send) => send());
  await expect(page.getByRole("heading", {name, exact: true})).toBeVisible({
    timeout: 10000
  });
  await expect(stalled).toHaveCount(0);
  await expect(
    hostPage.page.getByRole("button", {name: "Start!"})
  ).toBeEnabled();
  expect(
    Object.keys((await hostPage.getRoom(id))?.listUsers ?? {})
  ).toHaveLength(2);
  await hostPage.removeRoom(id);
});

test("a cancelled room subscription lets a guest return to the lobby", async ({
  hostPage,
  userPage
}) => {
  const page = userPage.page;
  const id = await hostPage.createRoom();
  const denied = await denyRequest(
    page,
    "q",
    new RegExp("^/games/" + id + "/?$")
  );
  await page.goto("/game/" + id);
  await expect.poll(denied).toBe(true);
  await expect(page.getByText("Couldn’t load this room.")).toBeVisible();
  await page.getByRole("link", {name: "Back to home"}).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", {name: "Create game"})).toBeEnabled();
  await hostPage.removeRoom(id);
});

for (const status of ["playing", "ended"]) {
  test(
    "a denied " +
      status +
      " transition never records a phantom finish and can be retried",
    async ({hostPage, userPage}) => {
      const page = hostPage.page;
      const name = "status-" + Date.now().toString(36);
      const id = await hostPage.createRoom({roomName: name});
      const errors: string[] = [];
      page.on("pageerror", (error) =>
        errors.push(
          [
            error.name,
            error.message,
            error.stack?.split("\n").slice(0, 3).join(" ")
          ].join(" ")
        )
      );
      const denied = await denyRequest(
        page,
        "p",
        new RegExp("^/games/" + id + "/status$"),
        status
      );
      await observeAnalytics(page);
      await page.reload();
      await userPage.openRoomByName(name);
      await page.getByRole("button", {name: "Start!"}).click();
      await expect.poll(denied, {timeout: 23000}).toBe(true);
      const alert = page.getByText("Unable to update the round. Try again.");
      await expect(alert).toBeVisible();
      expect(
        (await readAnalytics(page)).filter(({name}) => name === "game_finish")
      ).toHaveLength(0);
      expect(await hostPage.getRoomHistory(id)).toBeFalsy();
      expect((await hostPage.getRoom(id))?.status).toBe(
        status === "ended" ? "playing" : "countdown"
      );
      await page.getByRole("button", {name: "Try again", exact: true}).click();
      await expect(page.locator("#result")).toBeVisible({timeout: 20000});
      await hostPage.expectRoomHistory(id, {roundsPlayed: 1});
      expect(
        (await readAnalytics(page)).filter(({name}) => name === "game_finish")
      ).toHaveLength(1);
      expect(errors).toEqual([]);
      await hostPage.removeRoom(id);
    }
  );
}

test("clicks roll back visibly when one write is rejected and the next two inputs count", async ({
  hostPage,
  userPage
}) => {
  const page = userPage.page;
  const name = "retry-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  const errors: string[] = [];
  page.on("pageerror", (error) =>
    errors.push(
      [
        error.name,
        error.message,
        error.stack?.split("\n").slice(0, 3).join(" ")
      ].join(" ")
    )
  );
  const denied = await denyRequest(
    page,
    "m",
    new RegExp("^/games/" + id + "/listUsers/[^/]+$")
  );
  await page.reload();
  await userPage.openRoomByName(name);
  await hostPage.page.getByRole("button", {name: "Start!"}).click();
  const button = page.getByRole("button", {name: "Click", exact: true});
  await button.click({timeout: 10000});
  await expect.poll(denied).toBe(true);
  const alert = page.getByText("Couldn’t save that click. Try again.");
  await expect(alert).toBeVisible();
  await button.evaluate((target: HTMLButtonElement) => {
    target.click();
    target.click();
  });
  await expect(alert).toBeHidden();
  await expect
    .poll(
      async () =>
        Object.values((await hostPage.getRoom(id))?.listUsers ?? {}).find(
          (player) => player.username === "guestuser1"
        )?.clicks
    )
    .toBe(2);
  expect(errors).toEqual([]);
  await hostPage.removeRoom(id);
});

test("an offline username check cannot approve a name based on an empty cache", async ({
  page,
  baseURL
}) => {
  await restrictToLocalEmulators(page, baseURL);
  const offline = (url: URL) => url.port === "8080";
  await page.route(offline, (r) => r.abort());
  await page.goto("/");
  const field = page.getByRole("textbox", {name: "Username", exact: true});
  const submit = page.getByRole("button", {name: "Enter lobby"});
  await field.fill("cache-empty");
  await submit.click();
  await expect(
    page.getByRole("region", {name: "Play as a guest"}).getByRole("alert")
  ).toHaveText(/try again/i, {timeout: 18000});
  await expect(field).toHaveValue("cache-empty");
  await expect(submit).toBeEnabled();
  await page.unroute(offline);
  await submit.click();
  await expect(page.getByRole("button", {name: "Create game"})).toBeEnabled({
    timeout: 18000
  });
});

test("a background host can receive a new opponent even with playback blocked and keeps the page title on return", async ({
  hostPage,
  userPage
}) => {
  const host = hostPage.page;
  const errors: string[] = [];
  host.on("pageerror", (err) => errors.push(err.message));
  const roomName = "tab-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName});
  await host.evaluate(() => {
    document.title = "Original room title";
    HTMLMediaElement.prototype.play = () => {
      document.documentElement.dataset.plays = String(
        1 + Number(document.documentElement.dataset.plays ?? 0)
      );
      return Promise.reject(
        new DOMException("Blocked by test", "NotAllowedError")
      );
    };
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await userPage.openRoomByName(roomName);
  await expect
    .poll(() => host.evaluate(() => document.documentElement.dataset.plays))
    .toBe("1");
  await expect(host).toHaveTitle("New opponent!");
  await host.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.soft(host).toHaveTitle("Original room title");
  expect(errors).toEqual([]);
  await hostPage.removeRoom(id);
});

test("a rejected return leaves the round visible, offers a second attempt and never awards it twice", async ({
  hostPage,
  userPage
}) => {
  const host = hostPage.page;
  const roomName = "return-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName});
  const denied = await denyRequest(
    host,
    "m",
    new RegExp("^/games/" + id + "/?$"),
    "lobby"
  );
  await observeAnalytics(host);
  await host.reload();
  await userPage.openRoomByName(roomName);
  await host.getByRole("button", {name: "Start!"}).click();
  await host
    .getByRole("button", {name: "Click", exact: true})
    .click({timeout: 9000});
  const back = host.getByRole("button", {name: "Back to lobby"});
  await expect(host.locator("#result-container h2 b")).toHaveText(
    "guesthost1",
    {timeout: 15000}
  );
  await back.click();
  await expect.poll(denied).toBe(true);
  await expect(
    host.getByText("Unable to return to the lobby. Try again.")
  ).toBeVisible();
  await host.getByRole("button", {name: "OK", exact: true}).click();
  await expect(host.locator("#result")).toHaveText(/1st place/i);
  await expect(host.locator("#result-container h2 b")).toHaveText("guesthost1");
  await back.click();
  await expect(host.getByRole("button", {name: "Start!"})).toBeEnabled();
  await expect
    .poll(async () => (await hostPage.getRoom(id))?.status)
    .toBe("lobby");
  expect(
    (await readAnalytics(host)).filter((e) => e.name === "game_finish")
  ).toHaveLength(1);
  await hostPage.expectRoomHistory(id, {
    roundsPlayed: 1,
    gamesPlayed: [{winnerScore: 1, winnerUsername: "guesthost1"}]
  });
  await hostPage.removeRoom(id);
});

for (const blocked of ["signal", "ended", "persistent"] as const) {
  test(
    "Reaction records one finish after an interrupted transition - " + blocked,
    async ({hostPage, userPage}) => {
      const host = hostPage.page,
        guest = userPage.page;
      const name = "end-reaction-" + Date.now().toString(36);

      const id = await hostPage.createRoom({
        roomName: name,
        gameMode: "reaction"
      });
      const denied = await denyRequest(
        host,
        "p",
        new RegExp("^/games/" + id + "/reactionRounds/[^/]+/status$"),
        blocked === "signal" ? "signal" : "ended",
        (count) => count < (blocked === "persistent" ? 2 : 1)
      );
      await observeAnalytics(host);
      await host.reload();
      await userPage.openRoomByName(name);
      await host.getByRole("button", {name: "Start reaction round"}).click();
      await expect(guest.getByRole("button", {name: "Click!"})).toBeEnabled({
        timeout: 7000
      });
      await Promise.all([
        host.keyboard.press("Space"),
        guest.keyboard.press("Space")
      ]);
      await expect.poll(denied, {timeout: 7000}).toBe(true);
      const alert = host
        .getByRole("alert")
        .filter({hasText: "Unable to update the round."});

      const finishes = async () =>
        (await readAnalytics(host)).filter(
          (event) => event.name === "game_finish"
        );
      if (blocked === "persistent") {
        await expect.poll(denied.count).toBe(2);
        await expect(alert).toBeVisible();
        await expect(host.getByRole("button", {name: "Rematch"})).toHaveCount(
          0
        );
        expect(await finishes()).toHaveLength(0);
        expect(await hostPage.getRoomHistory(id)).toBeFalsy();
        await alert.getByRole("button", {name: "Try again"}).click();
      }
      await expect(host.getByRole("button", {name: "Rematch"})).toBeEnabled();
      await hostPage.expectRoomHistory(id, {
        roundsPlayed: 1,
        gamesPlayed: [{validReactions: 2}]
      });
      expect(await finishes()).toMatchObject([{params: {validReactions: 2}}]);
      await expect(alert).toHaveCount(0);
      await hostPage.removeRoom(id);
    }
  );
}

test("a rejected reaction is not locked in or counted and can be retried while open", async ({
  hostPage,
  userPage
}) => {
  const guest = userPage.page;
  const name = "input-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name, gameMode: "reaction"});
  const denied = await denyRequest(
    guest,
    "p",
    new RegExp("^/games/" + id + "/reactionRounds/[^/]+/results/[^/]+$")
  );
  await observeAnalytics(guest);
  await guest.reload();
  await userPage.openRoomByName(name);
  await hostPage.page
    .getByRole("button", {name: "Start reaction round"})
    .click();
  const button = guest.getByRole("button", {name: "Click!"});
  await expect(button).toBeEnabled({timeout: 7000});
  await guest.keyboard.press("Space");
  const notice = guest.getByText("Unable to save your reaction. Try again.");
  await expect(notice).toBeVisible();
  expect(denied()).toBe(true);
  const inputs = async () =>
    (await readAnalytics(guest)).filter(
      (event) => event.name === "reaction_input"
    );
  expect(await inputs()).toHaveLength(0);
  await expect(button).toBeEnabled();
  await button.click();
  await expect(notice).toHaveCount(0);
  await expect.poll(inputs).toMatchObject([{params: {inputType: "click"}}]);
  await expect(guest.getByText(/Your reaction was .* - click/i)).toBeVisible();
});

test("a refused host exit keeps the room open and records the exit only after retry", async ({
  hostPage
}) => {
  const {page} = hostPage;
  const id = await hostPage.createRoom();
  const raw = (await hostPage.getRoom(id))!;
  await hostPage.setRawRoomAsAdmin(id, {...raw, created: Date.now() - 65_000});
  const denied = await denyRequest(
    page,
    "p",
    new RegExp("^/games/" + id + "$")
  );
  await page.reload();
  await page
    .getByRole("button", {name: "Continue waiting"})
    .click({timeout: 15000});
  try {
    await page.getByRole("button", {name: "Go Back!"}).click();
    await expect.poll(denied).toBe(true);
    await expect(
      page.getByText("Couldn’t leave the room. Try again.")
    ).toBeVisible();
    expect(await hostPage.getRoomHistory(id)).toBeNull();
    expect(await hostPage.getRoom(id)).toBeTruthy();
    await page.getByRole("button", {name: "OK", exact: true}).click();
    await page.getByRole("button", {name: "Go Back!"}).click();
    await expect(page).toHaveURL(/\/$/);
    await hostPage.expectRoomHistory(id, {
      closedReason: "host-left",
      roundsPlayed: 0
    });
    expect(await hostPage.getRoom(id)).toBeNull();
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});

test("a refused rapid exit can be retried without counting a second burst", async ({
  hostPage,
  userPage
}) => {
  const {page} = hostPage;
  const roomName = "retry-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName});
  const raw = (await hostPage.getRoom(id))!;
  await hostPage.setRawRoomAsAdmin(id, {...raw, created: Date.now() - 65_000});
  const denied = await denyRequest(
    page,
    "p",
    new RegExp("^/games/" + id + "$")
  );
  await observeAnalytics(page);
  await page.reload();
  await page
    .getByRole("button", {name: "Continue waiting"})
    .click({timeout: 15000});
  try {
    await userPage.openRoomByName(roomName);
    await expect(userPage.page.getByText("Players (2/2)")).toBeVisible();
    await startAndClickRapidly(page, page);
    await expect.poll(denied).toBe(true);
    await expect(
      page.getByText("Couldn’t leave the room. Try again.")
    ).toBeVisible();
    await expect(
      page.getByRole("button", {name: "Click", exact: true})
    ).toHaveCount(0);
    expect(await hostPage.getRoomHistory(id)).toBeNull();
    expect(await hostPage.getRoom(id)).toBeTruthy();
    await page.getByRole("button", {name: "Try again", exact: true}).click();
    await expect(
      page.getByRole("dialog", {name: "Clicks too close together"})
    ).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await hostPage.expectRoomHistory(id, {
      closedReason: "host-left",
      roundsPlayed: 0
    });
    expect(await hostPage.getRoom(id)).toBeNull();
    expect(
      (await readAnalytics(page)).filter(
        (e) => e.name === "kicked_suspicion_hack"
      )
    ).toHaveLength(1);
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});
