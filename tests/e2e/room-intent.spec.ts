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
    await expect(other.getByText("Players (2/2)")).toBeVisible();
    await expect(other).toHaveURL("/game/" + id);
    expect(await events(other, "enter_room")).toEqual([]);
    expect(await events(other, "room_joined")).toEqual([]);
  } finally {
    await other.close();
  }
});
