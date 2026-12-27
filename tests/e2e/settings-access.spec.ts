import {expect, test} from "./fixtures";

for (const legacy of [false, true]) {
  test(
    (legacy ? "old game link to a room without a lease" : "current interface") +
      " keeps the room password on timer changes and dismisses settings with Escape",
    async ({hostPage}) => {
      const {page} = hostPage;
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.evaluate(() => sessionStorage.setItem("config", "{bad-json"));
      const id = await hostPage.createRoom({
        password: "test-pass",
        roomName: "Settings-" + Date.now()
      });
      try {
        const key = (await hostPage.getRoom(id))!.settings.password;
        expect(key).toBeTruthy();
        if (legacy) {
          // Leave the current page before simulating a room created by a pre-lease client.
          await page.goto("/how-to-play");
          await hostPage.makeRoomLegacy(id);
          await hostPage.patchRoomLifecycle(id, {
            hostLease: null,
            hostConnectionId: "legacy-owner"
          });
          await page.goto("/legacy/game/" + id);
          await expect(page).toHaveURL(new URL("/game/" + id, page.url()).href);
          await page.getByRole("button", {name: "Continue waiting"}).click();
          await expect
            .poll(async () => (await hostPage.getHostLease(id))?.ownerId)
            .toBe((await hostPage.getRoom(id))?.ownerUser.key);
        }
        const open = page.getByRole("button", {name: "Settings", exact: true});
        await expect(open).toBeVisible({timeout: 9000});
        await open.focus();
        await open.press("Enter");
        const panel = page.getByRole("complementary", {name: "Settings"});
        await expect(
          panel.getByRole("button", {name: "Close settings"})
        ).toBeFocused();
        await panel.getByLabel("Timer").selectOption("15");
        await panel.getByRole("button", {name: "Save settings"}).click();
        await expect
          .poll(async () => (await hostPage.getRoom(id))!.settings)
          .toMatchObject({timer: 15, password: key});
        await page.keyboard.press("Escape");
        await expect(open).toBeFocused();
        await expect(panel).toHaveCount(0);
        expect(errors).toEqual([]);
      } finally {
        await hostPage.removeRoom(id);
        await hostPage.removeDisconnectSignals(id);
      }
    }
  );
}

test("a player who arrives while settings are open keeps their seat", async ({
  hostPage
}) => {
  const {page} = hostPage;
  const id = await hostPage.createRoom({roomName: "Seats-" + Date.now()});
  try {
    const room = await hostPage.getRoom(id);
    if (!room) throw Error("Missing new lobby");
    await hostPage.setRawRoomAsAdmin(id, {
      ...room,
      settings: {...room.settings, maxUsers: 4}
    });
    await page.getByRole("button", {name: "Settings", exact: true}).click();
    const panel = page.getByRole("complementary", {name: "Settings"});
    const capacity = panel.getByLabel("Max number of users");
    await expect(capacity).toHaveValue("4");
    await capacity.selectOption("2");
    const fresh = await hostPage.getRoom(id);
    if (!fresh) throw Error("Missing live lobby");
    await hostPage.setRawRoomAsAdmin(id, {
      ...fresh,
      listUsers: {
        ...fresh.listUsers,
        guestA: {username: "A", rol: "visitor", clicks: 0},
        guestB: {username: "B", rol: "visitor", clicks: 0}
      }
    });
    await expect(capacity).toHaveValue("3");
    await expect(capacity.locator('option[value="2"]')).toHaveCount(0);
    await panel.getByRole("button", {name: "Save settings"}).click();
    await expect
      .poll(async () => (await hostPage.getRoom(id))?.settings.maxUsers)
      .toBe(3);
    expect(Object.keys((await hostPage.getRoom(id))!.listUsers)).toHaveLength(
      3
    );
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});

for (const gameMode of ["classic-speed", "reaction"] as const) {
  test(
    "the settings drawer closes and stays unavailable during " + gameMode,
    async ({hostPage}) => {
      const {page} = hostPage;
      const id = await hostPage.createRoom({
        gameMode,
        roomName: "Lock-" + Date.now()
      });
      try {
        const open = page.getByRole("button", {name: "Settings", exact: true});
        await open.click();
        const panel = page.getByRole("complementary", {name: "Settings"});
        await expect(panel).toBeVisible();
        const room = await hostPage.getRoom(id);
        if (!room) throw Error("Missing new room");
        const now = Date.now();
        const running =
          gameMode === "classic-speed"
            ? {status: "countdown", startTime: now}
            : {
                reactionCurrentRoundId: "sample",
                reactionRounds: {
                  sample: {
                    roundId: "sample",
                    status: "scheduled",
                    signalAt: now + 10_000,
                    windowMs: 1500
                  }
                }
              };
        await hostPage.setRawRoomAsAdmin(id, {...room, ...running});
        await expect(panel).toHaveCount(0);
        await expect(open).toHaveCount(0);
        await hostPage.setRawRoomAsAdmin(id, {
          ...room,
          ...(gameMode === "reaction"
            ? {
                reactionCurrentRoundId: "sample",
                reactionRounds: {
                  sample: {
                    roundId: "sample",
                    status: "ended",
                    signalAt: now,
                    windowMs: 1500
                  }
                }
              }
            : {})
        });
        await expect(open).toBeVisible();
        await expect(panel).toHaveCount(0);
      } finally {
        await hostPage.removeRoom(id);
        await hostPage.removeDisconnectSignals(id);
      }
    }
  );
}
