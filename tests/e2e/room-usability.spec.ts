import type {Locator, Page} from "@playwright/test";

import {expect, test} from "./fixtures";

const uniqueName = () => `room-${Date.now().toString(36)}`;

// locator.click() may programmatically scroll overflow:hidden ancestors that
// a person cannot scroll. Exercise only user scrolling and hit-test the button.
async function reachButton(page: Page, button: Locator, viewport: string) {
  await expect(button).toBeEnabled();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const size = page.viewportSize()!;
  const box = (await button.boundingBox())!;
  await page.mouse.move(
    Math.min(size.width - 8, box.x + box.width / 2),
    size.height / 2
  );
  if (box.y < 0 || box.y + box.height > size.height) {
    await page.mouse.wheel(0, box.y + box.height / 2 - size.height / 2);
  }
  await expect
    .poll(
      () =>
        button.evaluate((el) => {
          const {left, top, width, height} = el.getBoundingClientRect();
          return (
            [0.12, 0.5, 0.88].every((y) =>
              el.contains(
                document.elementFromPoint(left + width / 2, top + y * height)
              )
            ) &&
            left >= 0 &&
            left + width <= window.innerWidth
          );
        }),
      {message: `Button clipped at ${viewport}`, timeout: 3000}
    )
    .toBe(true);
}

test.describe("Room controls at fixed viewport sizes", () => {
  for (const [width, height, language] of [
    [1366, 720, "en"],
    [1366, 721, "en"],
    [1366, 768, "es"],
    [1280, 800, "en"],
    [1024, 768, "en"],
    [820, 780, "es"]
  ] as const) {
    test(`creates a room with the pointer at ${width}×${height} (${language})`, async ({
      hostPage
    }, testInfo) => {
      const {page} = hostPage;
      await page.setViewportSize({width, height});
      await page.context().addCookies([
        {
          name: "i18next",
          value: language,
          url: String(testInfo.project.use.baseURL)
        }
      ]);
      await page.goto("/");
      const button = page.getByRole("button", {
        name: language === "es" ? "Crear partida" : "Create game"
      });
      await reachButton(page, button, `${width}×${height}`);
      const {x, y, width: w, height: h} = (await button.boundingBox())!;
      await page.mouse.click(x + w / 2, y + h / 2);
      await expect(page).toHaveURL(/\/game\/[^/]+/, {timeout: 15000});
      hostPage.trackCreatedRoom();
      await expect(page.getByTestId("room-invite-prompt")).toBeVisible({
        timeout: 15000
      });
    });
  }

  test("keeps all settings and Save reachable on small, landscape and laptop screens", async ({
    hostPage
  }) => {
    const {page} = hostPage;
    await hostPage.createRoom({password: "test-only"});
    await page.getByRole("button", {name: "Settings", exact: true}).click();
    const panel = page.locator("aside.sidebar");
    const save = panel.getByRole("button", {name: "Save settings"});
    await expect(panel).toBeVisible();
    for (const [width, height] of [
      [320, 568],
      [844, 390],
      [390, 844],
      [1280, 720],
      [1366, 768]
    ]) {
      await page.setViewportSize({width, height});
      await expect
        .poll(() => panel.evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1);
      await reachButton(page, save, `${width}×${height}`);
    }
    await save.click();
    await expect(page.getByText("Settings updated")).toBeVisible();
  });
});

test("keeps a protected room locked on unrelated edits, supports change and explicit removal", async ({
  hostPage
}) => {
  const {page} = hostPage;
  const id = await hostPage.createRoom({password: "initial"});
  const get = async () => (await hostPage.getRoom(id))!.settings;
  const previous = (await get()).password;
  expect(previous).toBeTruthy();
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  const panel = page.locator("aside.sidebar");
  const save = panel.getByRole("button", {name: "Save settings"});
  const password = panel.locator('input[type="password"]');
  await panel.getByLabel("Timer").selectOption("15");
  await save.click();
  await expect.poll(get).toMatchObject({timer: 15, password: previous});
  await password.fill("replacement");
  await save.click();
  await expect
    .poll(async () => {
      const current = (await get()).password;
      return Boolean(
        current && current !== previous && current !== "replacement"
      );
    })
    .toBe(true);
  await expect(password).toHaveValue("");
  await panel.getByText("Delete password", {exact: true}).click();
  await expect.poll(async () => (await get()).password).toBeUndefined();
});

test("keeps unsaved settings when a second player joins and resets them on dismissal", async ({
  hostPage,
  userPage
}) => {
  const {page} = hostPage;
  const roomName = uniqueName();
  const id = await hostPage.createRoom({roomName});
  const settings = page.getByRole("button", {name: "Settings", exact: true});
  await settings.click();
  const panel = page.locator("aside.sidebar");
  const field = panel.getByRole("textbox", {name: "Room name"});
  const timer = panel.getByLabel("Timer");
  await field.fill("My draft");
  await timer.selectOption("15");
  await userPage.openRoomByName(roomName);
  await expect(page.getByText("guestuser1", {exact: true})).toBeVisible();
  await expect(field).toHaveValue("My draft");
  await expect(timer).toHaveValue("15");
  await panel.getByRole("button", {name: "Close settings"}).click();
  await settings.click();
  await expect(field).toHaveValue(roomName);
  await expect(timer).toHaveValue("10");
  expect((await hostPage.getRoom(id))!.roomName).toBe(roomName);
});

test("offers a manual invite instead of confirming a denied clipboard write", async ({
  hostPage
}) => {
  const {page} = hostPage;
  const id = await hostPage.createRoom({keepInvitePrompt: true});
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new DOMException("Denied", "NotAllowedError");
        }
      }
    });
  });
  await page
    .getByTestId("room-invite-prompt")
    .getByRole("button", {name: "Invite friends"})
    .click();
  const link = page.getByRole("textbox", {name: "Invitation link"});
  await expect(link).toBeVisible();
  const url = new URL(await link.inputValue());
  expect(url.pathname).toBe(`/game/${id}`);
  expect(Number(url.searchParams.get("invite"))).toBeGreaterThan(Date.now());
  await expect(page.getByText(/Link copied/)).toHaveCount(0);
});

test("a closed settings panel cannot pan the room sideways or cover short-screen players", async ({
  hostPage
}) => {
  const {page} = hostPage;
  await page.emulateMedia({reducedMotion: "reduce"});
  const id = await hostPage.createRoom({roomName: uniqueName()});
  try {
    const shell = page.locator(".room-shell");
    const first = page.locator(".opponent-row").first();
    const panel = page.getByRole("complementary", {name: "Settings"});
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [530, 310],
      [568, 320],
      [844, 390],
      [1366, 768]
    ]) {
      const view = width + "x" + height;
      await page.setViewportSize({width, height});
      await expect(first).toBeVisible();
      await expect
        .poll(
          () =>
            shell.evaluate((el) => {
              el.scrollLeft = 100;
              el.scrollTop = 0;
              return [el.scrollLeft, el.scrollWidth - el.clientWidth];
            }),
          {message: view}
        )
        .toEqual([0, 0]);
      await expect(first, view).toBeInViewport({ratio: 0.95});
      await expect(
        page.getByRole("button", {name: "Show QR code"}),
        view
      ).toBeInViewport({ratio: 0.95});
      await page.getByRole("button", {name: "Settings", exact: true}).click();
      await expect(panel, view).toBeInViewport({ratio: 0.99});
      const close = panel.getByRole("button", {name: "Close settings"});
      await expect(close).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(
        panel.getByRole("button", {name: "Save settings"})
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();
      await expect(close).toBeInViewport();
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect
        .poll(() => shell.evaluate((el) => el.scrollWidth - el.clientWidth), {
          message: view
        })
        .toBeLessThanOrEqual(1);
    }
  } finally {
    await hostPage.removeRoom(id);
  }
});
