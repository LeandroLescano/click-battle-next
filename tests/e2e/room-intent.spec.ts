import {restrictToLocalEmulators} from "./auth.utils";
import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

async function events(page: Page, name: string) {
  return (await readAnalytics(page)).filter((event) => event.name === name);
}

test("only the creator knows that a room name was generated", async ({
  hostPage
}) => {
  const host = hostPage.page;
  await observeAnalytics(host);
  const id = await hostPage.createRoom();
  expect((await hostPage.getRoom(id))?.roomName).toBeTruthy();
  expect(await events(host, "create_room")).toMatchObject([
    {params: {withCustomName: 0, withPassword: 0}}
  ]);
});

test("a password retry and reopening an existing seat are not new selections", async ({
  hostPage,
  userPage,
  baseURL
}) => {
  const name = "visit-" + Date.now().toString(36);
  const host = hostPage.page;
  const guest = userPage.page;
  await observeAnalytics(host);
  await observeAnalytics(guest);
  const id = await hostPage.createRoom({roomName: name, password: "cloud"});
  expect(await events(host, "create_room")).toMatchObject([
    {params: {withCustomName: 1, withPassword: 1}}
  ]);
  await userPage.openRoomByName(name);
  const password = guest.locator("#swal2-input");
  const submit = guest.getByRole("button", {name: "Enter", exact: true});
  await password.fill("wrong");
  await submit.click();
  await expect(guest.getByText("Incorrect password")).toBeVisible();
  expect(await events(guest, "room_joined")).toEqual([]);
  await password.fill("cloud");
  await submit.click();
  await expect(guest.getByText("Players (2/2)")).toBeVisible();
  await expect.poll(async () => events(guest, "room_joined")).toHaveLength(1);
  const attempts = await events(guest, "enter_room");
  expect(attempts).toHaveLength(1);
  expect.soft(attempts[0].params).not.toHaveProperty("withCustomName");
  expect.soft(attempts[0].params).toMatchObject({
    method: "list",
    viaInvite: 0,
    withPassword: 1
  });
  const recorded = JSON.stringify(await readAnalytics(guest));
  for (const value of [name, id, "cloud", "wrong"])
    expect(recorded).not.toContain(value);

  // The first tab still holds the visitor's seat, even though the room is full.
  const other = await guest.context().newPage();
  try {
    await restrictToLocalEmulators(other, baseURL);
    await observeAnalytics(other);
    await other.goto("/");
    await other.getByRole("button", {name: new RegExp(name)}).click();
    await expect(
      other.getByRole("dialog", {name: "Room open in another tab"})
    ).toBeVisible();
    await expect(other).toHaveURL("/");
    await expect(other.locator("#swal2-input")).toHaveCount(0);
    expect(await events(other, "enter_room")).toEqual([]);
    expect(await events(other, "room_joined")).toEqual([]);
  } finally {
    await other.close();
  }
  const after = await hostPage.getRoom(id);
  expect(Object.keys(after?.listUsers ?? {})).toHaveLength(2);
  await expect(host.getByText("Players (2/2)")).toBeVisible();
  await expect(guest.getByText("Players (2/2)")).toBeVisible();
});

test("a duplicate link cannot remove a live seat and a later tab can take a free seat", async ({
  hostPage,
  userPage,
  baseURL
}) => {
  const name = "links-" + Date.now().toString(36);
  const host = hostPage.page,
    guest = userPage.page;
  const id = await hostPage.createRoom({roomName: name});
  await userPage.openRoomByName(name);
  await expect(guest.getByText("Players (2/2)")).toBeVisible();
  const other = await guest.context().newPage();
  try {
    await restrictToLocalEmulators(other, baseURL);
    await observeAnalytics(other);
    await other.goto("/game/" + id);
    const dialog = other.getByRole("dialog", {
      name: "Room open in another tab"
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleDescription(/keep playing there/i);
    expect(await events(other, "room_joined")).toEqual([]);
    await dialog.getByRole("button", {name: "Accept"}).click();
    await expect(other).toHaveURL("/");
    await expect(host.getByText("Players (2/2)")).toBeVisible();
    await guest.getByRole("button", {name: "Go Back!"}).click();
    await expect(guest).toHaveURL("/");
    await expect(host.getByText("Players (1/2)")).toBeVisible();
    await other.goto("/game/" + id);
    await expect(other.getByText("Players (2/2)")).toBeVisible();
    await expect.poll(async () => events(other, "room_joined")).toHaveLength(1);
  } finally {
    await other.close();
  }
  await expect(host.getByText("Players (1/2)")).toBeVisible();
});

test("denying Web Locks does not prevent a normal guest from playing or leaving", async ({
  hostPage,
  userPage
}) => {
  const name = "fallback-" + Date.now().toString(36);
  const guest = userPage.page;
  await guest.addInitScript(() => {
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      get() {
        throw new DOMException("Denied", "SecurityError");
      }
    });
  });
  const id = await hostPage.createRoom({roomName: name});
  await guest.goto("/game/" + id);
  await expect(guest.getByText("Players (2/2)")).toBeVisible();
  await guest.getByRole("button", {name: "Go Back!"}).click();
  await expect(guest).toHaveURL("/");
  await expect(hostPage.page.getByText("Players (1/2)")).toBeVisible();
});
