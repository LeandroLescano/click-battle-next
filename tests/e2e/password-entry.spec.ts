import {expect, test} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

test("a live update keeps the guest's password draft and joins only once", async ({
  hostPage,
  userPage
}) => {
  const id = await hostPage.createRoom({password: "welcome"});
  const guest = userPage.page;
  await guest.goto(`/game/${id}`);
  const field = guest.locator('input[type="password"]');
  await expect(field).toHaveAccessibleName("Enter the password");
  await field.fill("wel");
  await observeAnalytics(guest);
  await hostPage.renewHostLease(id);
  const host = hostPage.page;
  await host.getByRole("button", {name: "Settings", exact: true}).click();
  const panel = host.locator("aside.sidebar");
  await panel.getByLabel("Timer").selectOption("15");
  await panel.getByRole("button", {name: "Save settings"}).click();
  await expect
    .poll(async () => (await hostPage.getRoom(id))?.settings.timer)
    .toBe(15);
  await expect(field).toHaveValue("wel");
  await expect(guest).toHaveURL(new RegExp("/game/" + id + "$"));
  const submit = guest.getByRole("button", {name: "Enter", exact: true});
  await submit.click();
  await expect(guest.getByText("Incorrect password")).toBeVisible();
  await field.fill("welcome");
  await submit.click();
  await expect(guest.getByText("Players (2/2)")).toBeVisible();
  await expect
    .poll(
      async () =>
        (await readAnalytics(guest)).filter((e) => e.name === "room_joined")
          .length
    )
    .toBe(1);
});

test("replacing a password while a guest is typing invalidates the previous prompt", async ({
  hostPage,
  userPage
}) => {
  const id = await hostPage.createRoom({password: "original"});
  const guest = userPage.page;
  await guest.goto(`/game/${id}`);
  const field = guest.locator("#swal2-input");
  await field.fill("original");
  const host = hostPage.page;
  await host.getByRole("button", {name: "Settings", exact: true}).click();
  const panel = host.locator("aside.sidebar");
  await panel.locator('input[type="password"]').fill("replacement");
  await panel.getByRole("button", {name: "Save settings"}).click();
  await expect(field).toHaveValue("");
  const submit = guest.getByRole("button", {name: "Enter", exact: true});
  await field.fill("original");
  await submit.click();
  await expect(guest.getByText("Incorrect password")).toBeVisible();
  await field.fill("replacement");
  await submit.click();
  await expect(guest.getByText("Players (2/2)")).toBeVisible();
});

test("closing a room dismisses the outstanding password prompt", async ({
  hostPage,
  userPage
}) => {
  const id = await hostPage.createRoom({password: "welcome"});
  const guest = userPage.page;
  await guest.goto(`/game/${id}`);
  const field = guest.locator("#swal2-input");
  await field.fill("we");
  await hostPage.removeRoom(id);
  await expect(guest).toHaveURL(/\/$/);
  await expect(field).toBeHidden();
  await expect(guest.getByRole("button", {name: "Create game"})).toBeEnabled();
});

test("cancelling a password prompt returns to the lobby without joining", async ({
  hostPage,
  userPage
}) => {
  const id = await hostPage.createRoom({password: "welcome"});
  const guest = userPage.page;
  await guest.goto(`/game/${id}`);
  await guest.getByRole("button", {name: "Cancel", exact: true}).click();
  await expect(guest).toHaveURL(/\/$/);
  await expect(guest.locator("#swal2-input")).toBeHidden();
  await expect(hostPage.page.getByText("Players (1/2)")).toBeVisible();
});

test("an expired private link requires a password and does not join on its own", async ({
  hostPage,
  userPage
}) => {
  const id = await hostPage.createRoom({password: "welcome"});
  const room = await hostPage.getRoom(id);
  const fragment = new URLSearchParams({pwd: room!.settings.password!});
  const guest = userPage.page;
  await guest.goto("/game/" + id + "?invite=1#" + fragment.toString());
  const field = guest.locator("#swal2-input");
  await expect(field).toBeVisible();
  await expect(hostPage.page.getByText("Players (1/2)")).toBeVisible();
  await field.fill("welcome");
  await guest.getByRole("button", {name: "Enter", exact: true}).click();
  await expect(guest.getByText("Players (2/2)")).toBeVisible();
  await expect(guest).toHaveURL(new RegExp("/game/" + id + "$"));
});

test("a password entry from the lobby follows the current room, even if its settings change", async ({
  hostPage,
  userPage
}) => {
  const title = "secret-" + Date.now().toString(36);
  const id = await hostPage.createRoom({password: "first", roomName: title});
  const host = hostPage.page,
    visitor = userPage.page;
  await userPage.openRoomByName(title);
  const field = visitor.locator("#swal2-input");
  await field.fill("draft");
  await host.getByRole("button", {name: "Settings", exact: true}).click();
  const panel = host.locator("aside.sidebar");
  await panel.locator('input[type="password"]').fill("changed");
  await panel.getByRole("button", {name: "Save settings"}).click();
  await expect(host.getByText("Settings updated")).toBeVisible();
  await expect(field).toHaveValue("");
  await expect(visitor).toHaveURL(new RegExp("/game/" + id + "$"));
  await expect(host.getByText("Players (1/2)")).toBeVisible();
  await field.fill("changed");
  await visitor.getByRole("button", {name: "Enter", exact: true}).click();
  await expect(host.getByText("Players (2/2)")).toBeVisible();
  await expect(visitor.getByText("Players (2/2)")).toBeVisible();
});
test("a room closed after selecting its lobby card dismisses an unfinished entry", async ({
  hostPage,
  userPage
}) => {
  const title = "closed-" + Date.now().toString(36);
  const id = await hostPage.createRoom({password: "example", roomName: title});
  await userPage.openRoomByName(title);
  const field = userPage.page.locator("#swal2-input");
  await field.fill("draft");
  await hostPage.removeRoom(id);
  await expect(field).toBeHidden();
  await expect(userPage.page).toHaveURL(/\/$/);
  await expect.poll(() => hostPage.getRoom(id)).toBeNull();
});
