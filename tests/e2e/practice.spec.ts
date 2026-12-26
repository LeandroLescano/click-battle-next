import {expect, test} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

test("three local practice signals distinguish early, valid and missed responses without scoring a match", async ({
  hostPage
}) => {
  const host = hostPage.page;
  const id = await hostPage.createRoom({
    roomName: "practice-" + Date.now().toString(36)
  });
  await observeAnalytics(host);
  const control = host.getByRole("button", {name: "Practice", exact: true});
  await control.click();
  const modal = host.getByRole("dialog", {name: "Reaction practice"});
  const target = modal.getByTestId("practice-target");
  const attempts = modal.getByRole("listitem");
  await expect(target).toBeFocused();
  await target.press("Enter");
  await expect(target).toHaveText("Wait…");
  const first = await target.boundingBox();
  await target.press("Space");
  await expect(attempts.nth(0)).toContainText("Too soon");
  await expect(target).toHaveText("Next signal");
  await target.click();
  await expect(target).toHaveText("GO!");
  expect(await target.boundingBox()).toEqual(first);
  await target.click();
  await expect(attempts.nth(1)).toHaveText(/\d+ ms/);
  await expect(target).toHaveText("Next signal");
  await target.press("Space");
  await expect(attempts.nth(2)).toContainText("Missed", {timeout: 6000});
  await expect(target).toHaveText("Practice again");
  const practiceEvents = await readAnalytics(host);
  expect(
    practiceEvents
      .filter((e) => e.name === "reaction_practice")
      .map((e) => e.params.outcome)
  ).toEqual(["started", "completed"]);
  expect(JSON.stringify(practiceEvents)).not.toContain(id);
  expect(
    practiceEvents.filter((e) =>
      ["reaction_input", "start_game", "game_finish"].includes(e.name)
    )
  ).toEqual([]);
  await target.click();
  await expect(attempts.filter({hasText: "—"})).toHaveCount(3);
  await host.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(control).toBeFocused();
  const room = await hostPage.getRoom(id);
  expect(room?.status).toBe("lobby");
  expect(Object.values(room?.listUsers ?? {})[0]?.clicks).toBe(0);
  expect(await hostPage.getRoomHistory(id)).toBeNull();
  await hostPage.removeRoom(id);
});

test("an arriving opponent stops practice and leaves the host in control of the Reaction lobby", async ({
  hostPage,
  userPage
}) => {
  const name = "arrival-" + Date.now().toString(36);
  const host = hostPage.page;
  const id = await hostPage.createRoom({roomName: name, gameMode: "reaction"});
  const control = host.getByRole("button", {name: "Practice", exact: true});
  await control.click();
  const target = host.getByTestId("practice-target");
  await target.click();
  await expect(target).toHaveText("Wait…");
  await host.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true
    });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "hidden");
  });
  await expect(
    host.getByRole("status").filter({hasText: "Practice paused"})
  ).toBeVisible();
  await expect(
    host.getByRole("dialog").getByRole("listitem").filter({hasText: "—"})
  ).toHaveCount(3);
  await target.click();
  await userPage.openRoomByName(name);
  await expect(target).toBeHidden();
  await expect(control).toBeHidden();
  await expect(
    userPage.page.getByRole("button", {name: "Practice", exact: true})
  ).toBeHidden();
  const room = await hostPage.getRoom(id);
  expect(room?.status).toBe("lobby");
  expect(room?.reactionCurrentRoundId).toBeFalsy();
  await userPage.page.getByRole("button", {name: "Go Back!"}).click();
  await expect(control).toBeVisible();
  await expect(host.getByRole("dialog")).toHaveCount(0);
  await host.getByRole("button", {name: "Show QR code"}).click();
  await expect(
    host.getByRole("img", {name: "QR code for this room"})
  ).toBeVisible();
  await host.keyboard.press("Escape");
  await hostPage.removeRoom(id);
});
