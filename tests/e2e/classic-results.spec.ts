import {expect, test} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

const newRoom = () => `classic-${Date.now().toString(36)}`;

test("a host that misses zero closes the round once and can play again", async ({
  hostPage,
  userPage
}) => {
  await observeAnalytics(hostPage.page);
  const roomName = newRoom();
  const id = await hostPage.createRoom({roomName});
  const host = hostPage.page;
  const visitor = userPage.page;
  await userPage.openRoomByName(roomName);
  await host.getByRole("button", {name: "Start!"}).click();
  for (const page of [host, visitor])
    await expect(
      page.getByRole("button", {name: "Click", exact: true})
    ).toBeEnabled({timeout: 8000});

  // Simulate a background tab resuming after the round. Jump only the
  // host's elapsed time, then restore its clock before the next countdown.
  // Moving Date.now() alone should have no effect on a synchronized game.
  const missDeadline = async () => {
    const restore = await host.evaluateHandle(() => {
      const descriptor = Object.getOwnPropertyDescriptor(performance, "now");
      const sample = performance.now.bind(performance);
      Object.defineProperty(performance, "now", {
        value: () => sample() + 20_000,
        configurable: true
      });
      document.dispatchEvent(new Event("visibilitychange"));
      return () => {
        if (descriptor) Object.defineProperty(performance, "now", descriptor);
        else Reflect.deleteProperty(performance, "now");
      };
    });
    try {
      await expect
        .poll(async () => (await hostPage.getRoom(id))?.status)
        .toBe("ended");
    } finally {
      await restore.evaluate((reset) => reset());
      await restore.dispose();
    }
  };
  await missDeadline();
  await expect(visitor.locator("#result")).toBeVisible();
  await hostPage.expectRoomHistory(id, {roundsPlayed: 1, hadAnyGame: true});
  await host.getByRole("button", {name: "Rematch"}).click();
  await expect
    .poll(async () => (await hostPage.getRoom(id))?.status)
    .toBe("countdown");
  await expect(
    host.getByRole("button", {name: "Click", exact: true})
  ).toBeEnabled({timeout: 8000});
  await missDeadline();
  await expect(host.locator("#result")).toBeVisible();
  await hostPage.expectRoomHistory(id, {roundsPlayed: 2, hadAnyGame: true});
  const events = await readAnalytics(host);
  const ready = events.filter((e) => e.name === "room_ready");
  expect(ready).toHaveLength(1);
  expect(ready[0].params.wait_seconds).toEqual(expect.any(Number));
  expect(ready[0].params.within_two_minutes).toBe(1);
  expect(JSON.stringify(events)).not.toContain(id);
  await hostPage.expectRoomHistory(id, {
    firstRivalMs: Math.round(Number(ready[0].params.wait_seconds) * 1000)
  });
  expect(
    events.filter((e) => e.name === "start_game").map((e) => e.params.isRematch)
  ).toEqual([0, 1]);
  expect(
    events.filter((e) => e.name === "game_finish").map((e) => e.params.users)
  ).toEqual([2, 2]);
  expect(JSON.stringify(events)).not.toContain(roomName);
  await host.getByRole("button", {name: "Go Back!"}).click();
  await hostPage.expectRoomHistory(id, {
    roundsPlayed: 2,
    closedReason: "host-left",
    gamesPlayed: [expect.anything(), expect.anything()]
  });
});

test("equal Classic scores agree on the trophy, local positions and the saved winner", async ({
  hostPage,
  userPage
}) => {
  const roomName = newRoom();
  const id = await hostPage.createRoom({roomName});
  const host = hostPage.page;
  const visitor = userPage.page;
  await userPage.openRoomByName(roomName);
  await host.getByRole("button", {name: "Start!"}).click();
  await Promise.all(
    [host, visitor].map((page) =>
      page
        .getByRole("button", {name: "Click", exact: true})
        .click({timeout: 9000})
    )
  );
  await Promise.all(
    [host, visitor].map((page) =>
      expect(page.locator("#result")).toBeVisible({timeout: 15000})
    )
  );
  const winner = (
    await host.locator("#result-container h2 b").innerText()
  ).trim();
  const players = Object.entries((await hostPage.getRoom(id))?.listUsers ?? {});
  expect(players).toHaveLength(2);
  const firstKey = players.map(([id]) => id).sort()[0];
  expect(winner).toBe(players.find(([id]) => id === firstKey)?.[1].username);
  for (const screen of [host, visitor])
    await expect(screen.getByText("Tie broken by player ID")).toBeVisible();
  await expect(visitor.locator("#result-container h2 b")).toHaveText(winner);
  const hostWon = winner === "guesthost1";
  await expect(host.locator("#result")).toHaveText(
    hostWon ? /1st place/i : /2nd place/i
  );
  await expect(visitor.locator("#result")).toHaveText(
    hostWon ? /2nd place/i : /1st place/i
  );
  await host.getByRole("button", {name: "Go Back!"}).click();
  await hostPage.expectRoomHistory(id, {
    roundsPlayed: 1,
    gamesPlayed: [
      {
        winnerScore: 1,
        winnerUsername: winner,
        numberOfUsers: 2
      }
    ]
  });
});
