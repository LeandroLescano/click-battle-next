import {restrictToLocalEmulators} from "./auth.utils";
import {expect, test} from "./fixtures";

for (const gameMode of ["classic-speed", "reaction"] as const) {
  test(`${gameMode} cancels player removal if the rival leaves the room`, async ({
    hostPage,
    userPage
  }) => {
    const host = hostPage.page;
    const guest = userPage.page;
    const name = "dismiss-" + Date.now().toString(36);
    const id = await hostPage.createRoom({roomName: name, gameMode});
    await userPage.openRoomByName(name);
    await expect(guest.getByText("Players (2/2)")).toBeVisible();
    const kick = host.getByRole("button", {
      name: "Kick guestuser1",
      exact: true
    });
    const dialog = host.getByRole("dialog", {name: "Remove this player?"});
    const cancel = dialog.getByRole("button", {name: "Cancel", exact: true});
    await kick.click();
    await expect(dialog.getByText("guestuser1", {exact: true})).toBeVisible();
    await expect(cancel).toBeFocused();
    await host.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(guest.getByText("Players (2/2)")).toBeVisible();
    await kick.click();
    await cancel.click();
    await expect(dialog).toBeHidden();
    await expect(guest.getByText("Players (2/2)")).toBeVisible();
    await kick.click();
    await expect(cancel).toBeFocused();
    await guest.close();
    await expect(dialog).toBeHidden();
    await expect(kick).toHaveCount(0);
    await expect
      .poll(async () => Object.keys((await hostPage.getRoom(id))!.listUsers))
      .toHaveLength(1);
  });
}

test("a Reaction host confirms the selected player on a short screen", async ({
  hostPage,
  userPage
}) => {
  const host = hostPage.page;
  const guest = userPage.page;
  const name = "remove-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name, gameMode: "reaction"});
  await userPage.openRoomByName(name);
  await expect(guest.getByText("Players (2/2)")).toBeVisible();
  await host.setViewportSize({width: 320, height: 568});
  await host.getByRole("button", {name: "Kick guestuser1"}).click();
  const modal = host.getByRole("dialog", {name: "Remove this player?"});
  await expect(modal.getByText("guestuser1", {exact: true})).toBeVisible();
  await expect(guest.getByText("Players (2/2)")).toBeVisible();
  const confirm = modal.getByRole("button", {name: "Kick", exact: true});
  const cancel = modal.getByRole("button", {name: "Cancel", exact: true});
  await expect(cancel).toBeFocused();
  // Wait for the opening animation before checking the final hit areas.
  const buttons = await modal.evaluate(async (panel) => {
    await document.fonts.ready;
    await Promise.allSettled(panel.getAnimations().map((a) => a.finished));
    return Array.from(panel.querySelectorAll("button"))
      .filter((b) => b.clientHeight)
      .map((b) => b.getBoundingClientRect().height);
  });
  expect(buttons).toHaveLength(2);
  expect(Math.min(...buttons)).toBeGreaterThanOrEqual(44);
  await expect(confirm).toBeInViewport({ratio: 1});
  await expect(cancel).toBeInViewport({ratio: 1});
  await confirm.click();
  await expect(
    guest.getByText("You have been removed by the host")
  ).toBeVisible();
  await expect(host.getByRole("button", {name: "Kick guestuser1"})).toHaveCount(
    0
  );
  const room = await hostPage.getRoom(id);
  expect(room?.status).toBe("lobby");
});

for (const gameMode of ["classic-speed", "reaction"] as const) {
  test(`${gameMode} targets only the selected rival when two visitors share a nickname`, async ({
    hostPage,
    userPage,
    page: second,
    baseURL
  }) => {
    await restrictToLocalEmulators(second, baseURL);
    const host = hostPage.page;
    const first = userPage.page;
    const roomName = "twins-" + Date.now().toString(36);
    await host
      .getByRole("combobox", {name: "Max number of users"})
      .selectOption("3");
    const id = await hostPage.createRoom({roomName, gameMode});
    await userPage.openRoomByName(roomName);
    await expect(first.getByText("Players (2/3)")).toBeVisible();
    await second.goto("/");
    await second
      .getByRole("textbox", {name: "Username", exact: true})
      .fill("guestuser1");
    await second.getByRole("button", {name: "Enter lobby"}).click();
    const card = second.getByRole("button", {name: new RegExp(roomName, "i")});
    await expect(card).toBeEnabled();

    const dialog = host.getByRole("dialog", {name: "Remove this player?"});
    await host
      .getByRole("button", {name: "Kick guestuser1", exact: true})
      .click();
    await expect(dialog).toBeVisible();
    await card.click();
    for (const p of [first, second, host])
      await expect(p.getByText("Players (3/3)")).toBeVisible();
    await expect(dialog).toBeHidden();

    const labels = await Promise.all(
      [first, second].map(async (p) => {
        const row = p.locator(".opponent-row.local p").first();
        await expect(row).toHaveText(/\[[AB]\] guestuser1$/);
        return (await row.textContent())!.match(/\[[AB]\] guestuser1$/)![0];
      })
    );
    expect([...labels].sort()).toEqual(["[A] guestuser1", "[B] guestuser1"]);
    for (const text of labels)
      await expect(
        host.getByRole("button", {name: "Kick " + text, exact: true})
      ).toHaveCount(1);
    const room = await hostPage.getRoom(id);
    expect(
      Object.values(room!.listUsers).filter((p) => p.username === "guestuser1")
    ).toHaveLength(2);

    await host
      .getByRole("button", {name: "Kick " + labels[1], exact: true})
      .click();
    await expect(dialog.getByText(labels[1], {exact: true})).toBeVisible();
    await dialog.getByRole("button", {name: "Kick", exact: true}).click();
    await expect(
      second.getByText("You have been removed by the host")
    ).toBeVisible();
    await expect(first.getByText("Players (2/3)")).toBeVisible();
    await expect(
      host.getByRole("button", {name: "Kick guestuser1", exact: true})
    ).toBeVisible();
    await expect(
      first.locator(".opponent-row.local p").first()
    ).not.toContainText("[");
  });
}
