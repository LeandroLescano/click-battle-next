import {expect, test} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

test("reloading a completed Classic round keeps the winner and rematch without recording another finish", async ({
  hostPage,
  userPage
}) => {
  const roomName = "resume-" + Date.now().toString(36);
  const host = hostPage.page,
    visitor = userPage.page;
  const id = await hostPage.createRoom({roomName});
  await userPage.openRoomByName(roomName);
  await observeAnalytics(host);
  await host.getByRole("button", {name: "Start!"}).click();
  await visitor
    .getByRole("button", {name: "Click", exact: true})
    .click({timeout: 9000});
  const winner = "#result-container h2 b";
  await expect(visitor.locator(winner)).toHaveText("guestuser1", {
    timeout: 15000
  });
  await expect
    .poll(() => hostPage.getRoomHistory(id))
    .toMatchObject({roundsPlayed: 1});
  await host.reload();
  await expect.soft(host.locator(winner)).toHaveText("guestuser1");
  await expect.soft(host.locator("#result")).toHaveText(/2nd place/i);
  await visitor.reload();
  await expect(visitor.locator(winner)).toHaveText("guestuser1");
  await expect(visitor.locator("#result")).toHaveText(/1st place/i);
  expect(
    (await readAnalytics(host)).filter((e) => e.name === "game_finish")
  ).toHaveLength(0);
  await expect
    .poll(() => hostPage.getRoomHistory(id))
    .toMatchObject({roundsPlayed: 1});
  await host.getByRole("button", {name: "Rematch"}).click();
  await expect
    .poll(async () => (await hostPage.getRoom(id))?.status)
    .toBe("countdown");
  await hostPage.removeRoom(id);
});
