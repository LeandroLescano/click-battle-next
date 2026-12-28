import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";

test.beforeEach(async ({hostPage, userPage}) => {
  const name = "keys-" + Date.now().toString(36);
  await hostPage.createRoom({roomName: name, gameMode: "reaction"});
  await observeAnalytics(userPage.page);
  await userPage.openRoomByName(name);
  await expect(
    hostPage.page.getByRole("button", {name: "Start reaction round"})
  ).toBeEnabled();
});

const inputs = async (guest: Page) =>
  (await readAnalytics(guest)).filter(
    (event) => event.name === "reaction_input"
  );
const start = async (host: Page) =>
  host.getByRole("button", {name: "Start reaction round"}).click();

test("the keyboard shortcut is ready at the same time as the signal", async ({
  hostPage,
  userPage
}) => {
  const guest = userPage.page;
  await guest.evaluate(() => {
    const observer = new MutationObserver(() => {
      const action = document.querySelector<HTMLButtonElement>(
        "button.reaction-battle-action--signal:enabled"
      );
      if (!action) return;
      observer.disconnect();
      const press = new KeyboardEvent("keydown", {
        code: "Space",
        key: " ",
        bubbles: true,
        cancelable: true
      });
      document.body.dispatchEvent(press);
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true
    });
  });
  await start(hostPage.page);
  await expect
    .poll(() => inputs(guest), {timeout: 10000})
    .toMatchObject([{params: {inputType: "key", resultStatus: "valid"}}]);
});

test("activation without a pointer submits once, but releasing a pointer never supplies a second input", async ({
  hostPage,
  userPage
}) => {
  const guest = userPage.page;
  await start(hostPage.page);
  const button = guest.getByRole("button", {name: "Click!"});
  await expect(button).toBeEnabled({timeout: 7000});
  await button.evaluate((el: HTMLButtonElement) => {
    // A held key must suppress the browser's default activation as well.
    const repeat = new KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      key: "Enter",
      repeat: true
    });
    if (el.dispatchEvent(repeat)) throw Error("Unblocked key repeat");
    // Pointer releases have a nonzero click count. Only a new activation
    // without a corresponding pointer event should use the click fallback.
    el.dispatchEvent(new MouseEvent("click", {bubbles: true, detail: 1}));
  });
  await expect(button).toBeEnabled();
  await button.evaluate((el: HTMLButtonElement) => {
    el.click();
    el.click();
  });
  await expect
    .poll(() => inputs(guest))
    .toMatchObject([{params: {inputType: "click", resultStatus: "valid"}}]);
  await expect(guest.getByText(/Your reaction was .* - click/i)).toBeVisible();
});

test("using the language menu does not play a reaction for the visitor", async ({
  hostPage,
  userPage
}) => {
  const guest = userPage.page;
  await start(hostPage.page);
  const button = guest.getByRole("button", {name: "Click!"});
  await expect(button).toBeEnabled({timeout: 7000});
  const language = guest.getByRole("button", {name: /^Language, English/});
  await language.press("Enter");
  await expect(guest.getByRole("menuitem", {name: "Español"})).toBeVisible();
  await guest.keyboard.press("Escape");
  await expect(language).toBeFocused();
  expect(await inputs(guest)).toEqual([]);
  await expect(button).toBeEnabled();
  await button.press("Space");
  await expect
    .poll(() => inputs(guest))
    .toMatchObject([{params: {inputType: "key", resultStatus: "valid"}}]);
});
