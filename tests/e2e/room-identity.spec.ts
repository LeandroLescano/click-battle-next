import {expect, test} from "./fixtures";

test("two different guests can share a display name without sharing host controls", async ({
  hostPage,
  userPage
}) => {
  const host = hostPage.page;
  const guest = userPage.page;
  const name = "names-" + Date.now().toString(36);
  await guest.getByRole("button", {name: "Profile", exact: true}).click();
  const profile = guest.getByRole("dialog", {name: "Profile"});
  await profile.getByRole("textbox", {name: "Username"}).fill("guesthost1");
  await profile.getByRole("button", {name: "Save", exact: true}).click();
  await expect(profile).toBeHidden();
  const id = await hostPage.createRoom({roomName: name});
  await userPage.openRoomByName(name);
  await expect(guest).toHaveURL(new RegExp("/game/" + id + "$"));
  for (const page of [host, guest]) {
    await expect(page.getByText("Players (2/2)")).toBeVisible();
    await expect(page.locator(".opponent-row.local")).toHaveCount(1);
  }
  await expect(
    guest.getByRole("button", {name: "Settings", exact: true})
  ).toHaveCount(0);
  await expect(guest.getByRole("button", {name: "Kick"})).toHaveCount(0);
  const kick = host.getByRole("button", {name: "Kick"});
  await expect(kick).toHaveCount(1);
  const label = (await guest
    .locator(".opponent-row.local p")
    .first()
    .textContent())!.trim();
  expect(label).toMatch(/^\[[AB]\] guesthost1$/);
  await expect(kick).toHaveAccessibleName("Kick " + label);
  await kick.click();
  const dialog = host.getByRole("dialog", {name: "Remove this player?"});
  await expect(dialog.getByText(label, {exact: true})).toBeVisible();
  await dialog.getByRole("button", {name: "Kick", exact: true}).click();
  await expect(host.getByText("Players (1/2)")).toBeVisible();
  await expect(
    guest.getByText("You have been removed by the host")
  ).toBeVisible();
});

test("a host can reopen their own room from the lobby after using browser Back", async ({
  hostPage
}) => {
  const host = hostPage.page;
  const name = "back-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name, password: "test"});
  await host.goBack();
  await expect(host).toHaveURL(/\/$/);
  await hostPage.openRoomByName(name);
  await expect(host).toHaveURL(new RegExp("/game/" + id + "$"));
  await expect(host.locator("#swal2-input")).toBeHidden();
  await expect(host.getByText("Players (1/2)")).toBeVisible();
  await expect(
    host.getByRole("button", {name: "Settings", exact: true})
  ).toBeVisible();
});

test("a legacy invitation opens a modern room without duplicating the visitor", async ({
  hostPage,
  userPage
}) => {
  const id = await hostPage.createRoom({
    password: "welcome",
    gameMode: "reaction"
  });
  const initial = await hostPage.getRoom(id);
  const guest = userPage.page;
  const query = new URLSearchParams({
    invite: String(Date.now() + 60000),
    pwd: initial!.settings.password!
  });
  const requests: string[] = [];
  guest.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/game/" + id) requests.push(url.search);
  });
  await guest.goto(`/legacy/game/${id}?${query}`);
  await expect(guest).toHaveURL(new RegExp("/game/" + id + "$"));
  expect(requests.join(" ")).not.toContain("pwd=");
  await expect(guest.locator("#swal2-input")).toBeHidden();
  await expect(
    guest.getByRole("button", {name: "Waiting for host"})
  ).toBeVisible();
  await expect(hostPage.page.getByText("Players (2/2)")).toBeVisible();
  await guest.getByRole("button", {name: "Go Back!"}).click();
  await expect(hostPage.page.getByText("Players (1/2)")).toBeVisible();
  await expect
    .poll(async () => (await hostPage.getRoom(id))?.ownerUser.key)
    .toBe(initial?.ownerUser.key);
});

test("an old kicked record cannot reserve the replacement seat or change the host identity", async ({
  hostPage,
  userPage
}) => {
  const name = "seat-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  const room = await hostPage.getRoom(id);
  const owner = room?.ownerUser.key;
  if (!room || !owner) throw Error("Missing test room");
  await hostPage.setRawRoomAsAdmin(id, {
    ...room,
    key: "outdated",
    listUsers: {
      [owner]: {
        username: room.ownerUser.username,
        rol: "owner",
        key: "old-copy",
        clicks: 0
      },
      removed: {
        username: "Old visitor",
        rol: "visitor",
        kickOut: true,
        clicks: 0,
        enterDate: {seconds: 1, nanoseconds: 0}
      }
    }
  });
  await userPage.openRoomByName(name);
  await expect(userPage.page).toHaveURL(new RegExp("/game/" + id + "$"));
  for (const page of [hostPage.page, userPage.page]) {
    await expect(page.getByText("Players (2/2)")).toBeVisible();
    await expect(page.locator(".opponent-row.local")).toHaveCount(1);
    await expect(page.getByText("Old visitor")).toHaveCount(0);
  }
  await expect(hostPage.page.getByRole("button", {name: "Kick"})).toHaveCount(
    1
  );
  await expect(userPage.page.getByRole("button", {name: "Kick"})).toHaveCount(
    0
  );
});

test("an old key with accents, spaces and a literal percent sign keeps the same database identity", async ({
  hostPage,
  userPage
}) => {
  const initial = await hostPage.createRoom({roomName: "Encuentro"});
  const id = "club ñ 50% " + Date.now();
  const room = (await hostPage.getRoom(initial))!;
  await hostPage.setRawRoomAsAdmin(id, {...room, key: initial});
  try {
    await hostPage.page.goto("/legacy/game/" + encodeURIComponent(id));
    await hostPage.page
      .getByRole("button", {name: "Continue waiting"})
      .click({timeout: 12000});
    await userPage.page.goto(
      "/legacy/game/" + encodeURIComponent(id) + "?via=qr"
    );
    await expect(hostPage.page.getByText("Players (2/2)")).toBeVisible();
    await expect(userPage.page.getByText("Players (2/2)")).toBeVisible();
    await expect
      .poll(
        async () =>
          Object.values((await hostPage.getRoom(id))!.listUsers).length
      )
      .toBe(2);
    await hostPage.page.getByRole("button", {name: "Go Back!"}).click();
    await expect.poll(() => hostPage.getRoom(id)).toBeNull();
    await expect(userPage.page).toHaveURL(/\/$/);
    expect(await hostPage.getRoom(initial)).toBeTruthy();
  } finally {
    for (const key of [initial, id]) {
      await hostPage.removeRoom(key);
      await hostPage.removeDisconnectSignals(key);
    }
  }
});
