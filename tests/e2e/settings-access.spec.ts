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
