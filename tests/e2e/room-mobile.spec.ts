import {expect, test, type Locator} from "./fixtures";

const reachable = async (item: Locator) => {
  await expect(item).toBeVisible();
  await expect(item).toBeInViewport({ratio: 0.94});
  await expect
    .poll(() =>
      item.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return el.contains(
          document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2
          )
        );
      })
    )
    .toBe(true);
};

test("the guest profile fits, validates a name and closes after an unchanged save", async ({
  hostPage: {page}
}) => {
  await page.setViewportSize({width: 320, height: 568});
  await page.getByRole("button", {name: "Profile", exact: true}).click();
  const dialog = page.getByRole("dialog", {name: "Profile"});
  const name = dialog.getByRole("textbox", {name: "Username"});
  const save = dialog.getByRole("button", {name: "Save", exact: true});
  await expect(name).toHaveValue("guesthost1");
  await reachable(name);
  await name.fill(" x ");
  await save.click();
  await expect(
    dialog.getByText("Username must be 3-25 characters")
  ).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription(
    "Username must be 3-25 characters"
  );
  await expect(dialog.getByRole("alert")).toHaveText(
    "Username must be 3-25 characters"
  );
  await name.fill("  guesthost1  ");
  await expect(name).not.toHaveAttribute("aria-invalid", "true");
  await page.setViewportSize({width: 844, height: 390});
  await save.scrollIntoViewIfNeeded();
  await reachable(save);
  await save.click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("user"))).toBeNull();
  await page.getByRole("button", {name: "Profile", exact: true}).click();
  await expect(name).toHaveValue("guesthost1");
  await name.fill("CancelThisEdit");
  const close = dialog.getByRole("button", {name: "Close", exact: true});
  await close.click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", {name: "Profile", exact: true}).click();
  await expect(name).toHaveValue("guesthost1");
  await name.press("Enter");
  await expect(dialog).toHaveCount(0);
});

test("a landscape Classic host can read the winner, rematch and return without losing the header", async ({
  hostPage,
  userPage
}) => {
  const name = "Long Classic Room " + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  const host = hostPage.page;
  await host.setViewportSize({width: 844, height: 390});
  await reachable(host.getByRole("button", {name: "Go Back!"}));
  const start = host.getByRole("button", {name: "Start!"});
  await reachable(start);
  await userPage.openRoomByName(name);
  await start.click();
  await host
    .getByRole("button", {name: "Click", exact: true})
    .click({timeout: 8000});
  await expect(host.locator("#result")).toHaveText(/1st place/i, {
    timeout: 15000
  });
  await reachable(host.locator("#result-container h2 b"));
  await reachable(host.getByRole("button", {name: "Rematch"}));
  await reachable(host.getByRole("button", {name: "Go Back!"}));
  await hostPage.removeRoom(id);
});

test("landscape Reaction keeps the full button accessible before the signal and on rematch", async ({
  hostPage,
  userPage
}) => {
  const name = "Reaction " + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name, gameMode: "reaction"});
  const host = hostPage.page;
  await userPage.openRoomByName(name);
  await host.setViewportSize({width: 844, height: 390});
  const start = host.getByRole("button", {name: "Start reaction round"});
  await expect(start).toBeEnabled();
  await reachable(start);
  await start.click();
  await reachable(host.getByRole("button", {name: "Stay ready..."}));
  await expect(host.getByRole("button", {name: "Click!"})).toBeVisible({
    timeout: 7000
  });
  await host.getByRole("button", {name: "Click!"}).click();
  await expect(host.getByRole("button", {name: "Rematch"})).toBeVisible({
    timeout: 9000
  });
  await reachable(host.getByRole("button", {name: "Rematch"}));
  await reachable(host.getByRole("button", {name: "Go Back!"}));
  await hostPage.removeRoom(id);
});
