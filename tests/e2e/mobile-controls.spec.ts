import type {Page} from "@playwright/test";

import {expect, test} from "./fixtures";

const phoneSizes = [
  [320, 640],
  [320, 568],
  [375, 667],
  [390, 844],
  [767, 800],
  [768, 1024],
  [768, 640],
  [804, 540],
  [805, 542],
  [480, 320],
  [512, 360],
  [568, 320],
  [640, 320],
  [844, 390],
  [1024, 768]
] as const;

async function checkRoom(page: Page) {
  const stage = page.locator(".room-stage");
  const players = stage.locator(".opponents-container");
  const first = players.locator(".opponent-row").first();
  const box = stage.getByRole("checkbox");
  await expect(box).not.toBeChecked();
  await expect(first).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of phoneSizes) {
    const size = width + "x" + height;
    await page.setViewportSize({width, height});
    await stage.evaluate((el) => {
      el.parentElement!.scrollTop = 0;
      el.querySelector(".opponents-container")!.scrollTop = 0;
    });
    await expect
      .poll(
        () =>
          stage.evaluate((el) => {
            const rect = (selector: string) =>
              el.querySelector(selector)!.getBoundingClientRect();
            const heading = rect(".room-leaderboard h2");
            const list = rect(".opponents-container");
            const player = rect(".opponent-row");
            const opt = rect(".reaction-battle-leaderboard label");
            const hit = rect(".reaction-battle-hit-zone");
            const invite = el
              .querySelector(".room-invite")
              ?.getBoundingClientRect();
            const issues = [];
            if (list.top < heading.bottom - 1) issues.push("title");
            if (player.top < list.top - 1 || player.bottom > list.bottom + 1)
              issues.push("row clipped");
            if (list.bottom > opt.top + 1 || player.bottom > opt.top + 1)
              issues.push("consent");
            if (invite && Math.max(opt.bottom, hit.bottom) > invite.top + 1)
              issues.push("invite");
            if (
              el.parentElement!.scrollWidth >
              el.parentElement!.clientWidth + 1
            )
              issues.push("pan");
            if (hit.bottom > window.innerHeight + 1) issues.push("action");
            if (
              el.querySelector(".reaction-battle-root[data-solo]") &&
              window.innerHeight >= window.innerWidth &&
              invite &&
              invite.bottom > window.innerHeight + 1
            )
              issues.push("hidden invite");
            return issues;
          }),
        {message: size, timeout: 2500}
      )
      .toEqual([]);
  }
  await page.setViewportSize({width: 320, height: 568});
  await box.check();
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(box).not.toBeChecked();
}

test("Reaction keeps player rows, opt-in and invitations separate on phones", async ({
  hostPage,
  userPage
}) => {
  const name = "Touch " + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name, gameMode: "reaction"});
  try {
    await checkRoom(hostPage.page);
    for (const name of ["Go Back!", "Settings"]) {
      const control = hostPage.page.getByRole("button", {name, exact: true});
      await expect(control.locator("svg")).toHaveAttribute(
        "aria-hidden",
        "true"
      );
      expect(
        await control.evaluate((button) => {
          const icon = button.querySelector("path")!;
          return getComputedStyle(icon).fill === getComputedStyle(button).color;
        })
      ).toBe(true);
    }
    await userPage.openRoomByName(name);
    const opponent = userPage.page;
    await expect(opponent.locator(".opponent-row")).toHaveCount(2);
    await checkRoom(opponent);
    await expect(hostPage.page.locator(".opponent-row")).toHaveCount(2);
    for (const page of [hostPage.page, opponent]) {
      const last = page.locator(".opponent-row").last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ratio: 0.95});
    }
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});

test("a phone can jump to rooms, keep the draft and join when a seat opens", async ({
  hostPage,
  userPage
}) => {
  const {page} = userPage;
  await page.setViewportSize({width: 320, height: 568});
  const draft = page.getByRole("textbox", {name: /room name/i});
  await draft.fill("Next room");
  const name = "Seats " + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  try {
    const room = await hostPage.getRoom(id);
    if (!room) throw new Error("Missing room");
    const jump = page.getByRole("link", {name: "Available rooms", exact: true});
    const card = page.getByRole("button", {name: new RegExp(name)});
    await expect(card).toBeEnabled();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(
      page.getByRole("button", {name: "Create game"})
    ).toBeInViewport({ratio: 0.98});
    await expect(jump).toBeInViewport({ratio: 0.95});
    await jump.focus();
    await jump.press("Enter");
    await expect(
      page.getByRole("heading", {name: "Available rooms"})
    ).toBeFocused();
    await expect(draft).toHaveValue("Next room");
    await expect(
      page.locator(".games-container .button-card").first()
    ).toBeInViewport({ratio: 0.95});
    await card.scrollIntoViewIfNeeded();
    const occupied = Object.fromEntries(
      Array.from({length: room.settings.maxUsers - 1}, (_, i) => [
        "spectator" + i,
        {username: "Player" + i, rol: "visitor", clicks: 0}
      ])
    );
    await hostPage.setRawRoomAsAdmin(id, {
      ...room,
      listUsers: {...room.listUsers, ...occupied}
    });
    await expect(card).toBeDisabled();
    await expect(card).toHaveAccessibleName(/Room is full/);
    for (const colorScheme of ["dark", "light"] as const) {
      await page.emulateMedia({colorScheme});
      const capacity = page.getByLabel("Max number of users", {exact: true});
      const icon = capacity.locator("..").locator("svg");
      await expect(icon).toHaveAttribute("aria-hidden", "true");
      await expect(icon.locator("path")).toHaveCSS(
        "stroke",
        await capacity.evaluate((el) => getComputedStyle(el).color)
      );
      const arrow = await icon.boundingBox();
      const select = await capacity.boundingBox();
      if (!arrow || !select) throw Error("Hidden capacity control");
      expect(
        Math.abs(arrow.y + arrow.height / 2 - select.y - select.height / 2)
      ).toBeLessThanOrEqual(1);
      const background = await card.evaluate(
        (el) => getComputedStyle(el).backgroundColor
      );
      for (const text of ["Classic Speed", "Room is full"]) {
        await expect(card.getByText(text, {exact: true})).not.toHaveCSS(
          "color",
          background
        );
      }
    }
    await hostPage.setRawRoomAsAdmin(id, {...room});
    await expect(card).toBeEnabled();
    await expect(card).not.toHaveAccessibleName(/Room is full/);
    await card.click();
    await expect(page).toHaveURL(new RegExp("/game/" + id + "$"));
    await expect(page.locator(".room-stage .opponent-row")).toHaveCount(2);
  } finally {
    await hostPage.removeRoom(id);
    await hostPage.removeDisconnectSignals(id);
  }
});
