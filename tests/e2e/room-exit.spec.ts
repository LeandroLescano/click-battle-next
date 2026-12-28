import {prepareSocketTest, restrictToLocalEmulators} from "./auth.utils";
import {expect, test, type Page} from "./fixtures";
import {startAndClickRapidly} from "./rapid-clicks";
import {inspectDatabaseMessages} from "./realtime-messages";

async function holdExit(page: Page, id: string) {
  let release: (() => void) | undefined;
  let count = 0;
  await prepareSocketTest(page);
  await page.routeWebSocket(
    (url) =>
      ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "9000",
    (client) => {
      const server = client.connectToServer();
      inspectDatabaseMessages(client, server, ({d}, forward) => {
        if (
          d?.a === "p" &&
          d.b?.p === "/games/" + id &&
          d.b?.d === null &&
          ++count === 1
        ) {
          release = forward;
          return;
        }
        forward();
      });
    }
  );
  await page.reload();
  await page
    .getByRole("button", {name: "Continue waiting"})
    .click({timeout: 15000});
  await expect(
    page.getByRole("button", {name: "Settings", exact: true})
  ).toBeVisible();
  return {count: () => count, resume: () => release?.()};
}

test("an exit already in flight cannot remove a room transferred to another host session", async ({
  hostPage
}) => {
  const {page} = hostPage;
  const id = await hostPage.createRoom();
  const before = (await hostPage.getRoom(id))!;
  await hostPage.setRawRoomAsAdmin(id, {
    ...before,
    created: Date.now() - 65_000
  });
  const socket = await holdExit(page, id);
  try {
    await page.getByRole("button", {name: "Go Back!"}).click();
    await expect.poll(socket.count).toBe(1);
    await hostPage.replaceHostLeaseSession(id, "new-session");
    socket.resume();
    await expect(page).toHaveURL(/\/$/);
    // Establish a second acknowledged database round trip before checking the room.
    await expect
      .poll(async () => (await hostPage.getHostLease(id))?.sessionId)
      .toBe("new-session");
    expect(await hostPage.getRoomHistory(id)).toBeNull();
    expect(socket.count()).toBe(1);
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});

test("a copied tab cannot silently share a host lease", async ({
  hostPage,
  baseURL
}) => {
  const first = hostPage.page;
  const id = await hostPage.createRoom();
  const previous = (await hostPage.getHostLease(id))!;
  const second = await first.context().newPage();
  await restrictToLocalEmulators(second, baseURL);
  try {
    // Browsers copy sessionStorage when opening a document with an opener.
    await second.addInitScript(
      ({key, value}) => sessionStorage.setItem(key, value),
      {key: "host-room-session:" + id, value: previous.sessionId}
    );
    await second.goto("/game/" + id);
    await expect(
      second.getByRole("button", {name: "Settings", exact: true})
    ).toBeVisible();
    await expect(first).toHaveURL(/\/$/);
    const actual = (await hostPage.getHostLease(id))!;
    expect(actual.sessionId).not.toBe(previous.sessionId);
    expect(actual.ownerId).toBe(previous.ownerId);
  } finally {
    await second.close();
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});

test("a quick exit after reopening a checkpoint closes exactly the saved rounds", async ({
  hostPage
}) => {
  const {page} = hostPage;
  const id = await hostPage.createRoom();
  const owner = (await hostPage.getHostLease(id))!.ownerId;
  const round = {roundId: "short", maxClicks: 4, timer: 5, numberOfUsers: 2};
  await hostPage.setRoomHistory(id, {
    recordedBy: owner,
    gamesPlayed: [round],
    roundsPlayed: 1,
    firstRivalMs: 1250,
    created: new Date(Date.now() - 11_000),
    maxUsersConnected: 3
  });
  await page.reload();
  await page
    .getByRole("button", {name: "Continue waiting"})
    .click({timeout: 15000});
  await page.getByRole("button", {name: "Go Back!"}).click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => hostPage.getRoom(id)).toBeNull();
  await hostPage.expectRoomHistory(id, {
    closedReason: "host-left",
    firstRivalMs: 1250,
    roundsPlayed: 1,
    gamesPlayed: [round],
    maxUsersConnected: 3
  });
});

test("a short empty room does not inflate the list of saved rooms", async ({
  hostPage
}) => {
  const id = await hostPage.createRoom();
  await hostPage.page.getByRole("button", {name: "Go Back!"}).click();
  await expect(hostPage.page).toHaveURL(/\/$/);
  await expect.poll(() => hostPage.getRoom(id)).toBeNull();
  expect(await hostPage.getRoomHistory(id)).toBeNull();
});

test("a rapid exit cannot delete a room recovered by another host session", async ({
  hostPage,
  userPage
}) => {
  const {page} = hostPage;
  const roomName = "burst-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName});
  const before = (await hostPage.getRoom(id))!;
  await hostPage.setRawRoomAsAdmin(id, {
    ...before,
    created: Date.now() - 65_000
  });
  const socket = await holdExit(page, id);
  try {
    await userPage.openRoomByName(roomName);
    await expect(userPage.page.getByText("Players (2/2)")).toBeVisible();
    await startAndClickRapidly(page, page);
    await expect.poll(socket.count).toBe(1);
    await hostPage.replaceHostLeaseSession(id, "recovered-session");
    socket.resume();
    await expect(page).toHaveURL(/\/$/);
    await expect
      .poll(async () => (await hostPage.getHostLease(id))?.sessionId)
      .toBe("recovered-session");
    await expect(userPage.page.getByText("Players (2/2)")).toBeVisible();
    expect(await hostPage.getRoomHistory(id)).toBeNull();
    expect(socket.count()).toBe(1);
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});
