import {test, expect} from "./fixtures";

test("storage quota errors do not strand the host or create an extra room", async ({
  hostPage,
  userPage
}) => {
  const {page} = hostPage;
  const name = "Quota-" + Date.now();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.name));
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.startsWith("host-room-session:"))
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  const id = await hostPage.createRoom({
    roomName: name,
    keepInvitePrompt: true
  });
  try {
    const first = (await hostPage.getHostLease(id))!;
    const listed = userPage.page.getByRole("button", {name: new RegExp(name)});
    await expect(listed).toHaveCount(1);
    expect(first.ownerId).toBeTruthy();
    expect(first.sessionId).toBeTruthy();
    await expect(page.getByTestId("room-invite-prompt")).toBeVisible();
    expect((await hostPage.getHostLease(id))?.sessionId).toBe(first.sessionId);
    await expect(page.getByText(/couldn't create the room/i)).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});

test("the previous lobby creates the room, owner and lease in one write", async ({
  hostPage,
  userPage
}) => {
  const {page} = hostPage;
  const name = "Classic-" + Date.now();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.name));
  await page.evaluate(() => localStorage.setItem("newStyle", "false"));
  await page.goto("/legacy");
  const main = page.getByRole("main");
  await main.getByRole("textbox", {name: "Room name"}).fill(name);
  await main.getByLabel("Timer").selectOption("15");
  await main.getByRole("button", {name: "Create game"}).click();
  await page.waitForURL(/\/game\/[^/]+$/);
  const id = new URL(page.url()).pathname.split("/").pop()!;
  try {
    await expect(page.getByTestId("room-invite-prompt")).toBeVisible();
    const game = await hostPage.getRoom(id);
    expect(game).toMatchObject({
      roomName: name,
      settings: {timer: 15},
      gameMode: "classic-speed",
      status: "lobby",
      hostLease: {ownerId: game?.ownerUser.key}
    });
    expect(Object.keys(game!.listUsers)).toEqual([game!.ownerUser.key]);
    await userPage.page.getByRole("button", {name: new RegExp(name)}).click();
    await expect(
      page.getByRole("button", {name: "Start!", exact: true})
    ).toBeEnabled();
    expect(errors).toEqual([]);
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});
