import type {Page} from "@playwright/test";

import {restrictToLocalEmulators} from "../e2e/auth.utils";
import {
  test,
  expect,
  getTestAdminAuth,
  getTestAdminFirestore
} from "../e2e/fixtures";

const unique = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function setup(page: Page, baseURL: string | undefined) {
  await restrictToLocalEmulators(page, baseURL);
  // The Auth emulator uses the Google popup SDK. Only allow this public
  // JavaScript asset. All accounts, identity requests and popups stay local.
  await page.context().route(
    (url) => !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
    (route) => route.abort()
  );
  await page.route("https://apis.google.com/**", (route) => {
    const request = route.request();
    return request.method() === "GET" && request.resourceType() === "script"
      ? route.continue()
      : route.abort();
  });
}

async function provider(page: Page, email: string) {
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", {name: "Google", exact: true}).click();
  const dialog = await popup;
  await dialog.waitForURL(/^http:\/\/localhost:9099\//);
  await dialog
    .getByText(/add new account/i)
    .first()
    .click({timeout: 15000});
  await dialog.locator("#email-input").fill(email);
  await dialog.locator("#display-name-input").fill("Demo Account");
  await dialog.locator("#sign-in").click();
}

async function account() {
  const id = unique();
  const data = {
    username: "Pilot" + id,
    email: id + "@example.invalid",
    points: 10,
    providers: ["google.com"],
    maxScores: [{time: 5, clicks: 4, date: new Date()}],
    userPreferences: {allowEmailContact: false, lastFeedbackRequest: new Date()}
  };
  const ref = await getTestAdminFirestore().collection("users").add(data);
  return {...data, ref};
}

async function verifyProfile(
  page: Page,
  profile: {email: string; username: string}
) {
  await expect(
    page.getByRole("button", {name: "Google", exact: true})
  ).toBeHidden({timeout: 10000});
  await page.getByRole("button", {name: "Profile", exact: true}).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Email", {exact: true})).toHaveValue(
    profile.email
  );
  await expect(dialog.getByLabel("Username", {exact: true})).toHaveValue(
    profile.username
  );
  expect(
    await page.evaluate(
      () =>
        !sessionStorage.getItem("objUser") && !sessionStorage.getItem("userKey")
    )
  ).toBe(true);
  await page.keyboard.press("Escape");
}

test("saving an anonymous round preserves existing scores and the new duration after reload", async ({
  hostPage,
  userPage,
  baseURL
}) => {
  const profile = await account();
  const page = hostPage.page;
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.name));
  await setup(page, baseURL);
  try {
    const id = await hostPage.createRoom();
    await userPage.page.goto(`/game/${id}`);
    await page.getByRole("button", {name: "Start!", exact: true}).click();
    await page.getByRole("button", {name: "Click", exact: true}).click();
    await expect(page.getByRole("button", {name: "Rematch"})).toBeVisible({
      timeout: 16000
    });
    await page.getByRole("button", {name: "Go Back!"}).click();
    // Visiting public routes after playing must keep the guest's score in memory.
    await page.getByRole("link", {name: "How to play", exact: true}).click();
    await page.getByRole("link", {name: "Try the Click Speed Test"}).click();
    await expect(page.getByTestId("click-speed-test-start")).toBeVisible();
    await page.locator("header a[href='/']").click();
    await page.getByText("Save my data").click();
    await provider(page, profile.email);
    await verifyProfile(page, profile);
    await page.reload();
    await verifyProfile(page, profile);
    const data = (await profile.ref.get()).data();
    expect(data).toMatchObject({
      username: profile.username,
      points: 10,
      maxScores: [
        {time: 5, clicks: 4},
        {time: 10, clicks: 1}
      ]
    });
    expect(errors).toEqual([]);
  } finally {
    await profile.ref.delete();
  }
});

test("a provider change in another tab replaces all cached account fields", async ({
  page,
  baseURL
}) => {
  await setup(page, baseURL);
  const first = await account(),
    second = await account();
  try {
    await page.goto("/");
    await provider(page, first.email);
    await verifyProfile(page, first);
    const other = await page.context().newPage();
    await other.goto("/");
    await verifyProfile(other, first);
    await other.evaluate(() => {
      sessionStorage.setItem("objUser", "stale");
      sessionStorage.setItem("userKey", "stale");
    });
    await page.getByRole("button", {name: "Log out"}).click();
    await expect(
      other.getByRole("button", {name: "Google", exact: true})
    ).toBeVisible({timeout: 12000});
    await provider(page, second.email);
    await verifyProfile(page, second);
    await verifyProfile(other, second);
    await other.reload();
    await verifyProfile(other, second);
  } finally {
    await first.ref.delete();
    await second.ref.delete();
  }
});

test("new accounts can name their profile and persist their contact preference", async ({
  page,
  baseURL
}) => {
  await setup(page, baseURL);
  const id = unique(),
    email = id + "@example.invalid",
    username = "Guest" + id;
  const query = getTestAdminFirestore()
    .collection("users")
    .where("email", "==", email);
  try {
    await page.goto("/");
    await provider(page, email);
    const dialog = page.getByRole("dialog", {name: "Enter your username"});
    await dialog
      .getByRole("textbox", {name: "Username", exact: true})
      .fill(username);
    await dialog.getByRole("button", {name: "Choose"}).click();
    await page.getByRole("button", {name: "Decline"}).click();
    await expect
      .poll(async () => (await query.get()).docs[0]?.data())
      .toMatchObject({username, userPreferences: {allowEmailContact: false}});
    await page.reload();
    await verifyProfile(page, {email, username});
    await expect(
      page.getByText("Allow email contact", {exact: true})
    ).toHaveCount(0);
    expect((await query.get()).size).toBe(1);
  } finally {
    const docs = await query.get();
    await Promise.all(docs.docs.map((doc) => doc.ref.delete()));
  }
});

test("profile contact is readable in light mode, toggles by label and saves only on confirmation", async ({
  page,
  baseURL
}) => {
  await setup(page, baseURL);
  const seed = await account();
  try {
    await page.emulateMedia({colorScheme: "light"});
    await page.setViewportSize({width: 320, height: 568});
    await page.goto("/");
    await provider(page, seed.email);
    await verifyProfile(page, seed);
    const profile = page.getByRole("button", {name: "Profile", exact: true});
    const dialog = page.getByRole("dialog", {name: "Profile"});
    const toggle = dialog.getByRole("switch", {name: "Allow contact by email"});
    const label = dialog.getByText("Allow contact by email", {exact: true});
    await profile.click();
    await expect(toggle).not.toBeChecked();
    await expect(label).not.toHaveCSS("color", "rgb(255, 255, 255)");
    await label.click();
    await expect(toggle).toBeChecked();
    await dialog.getByRole("button", {name: "Close", exact: true}).click();
    await expect(dialog).toHaveCount(0);
    await profile.click();
    await expect(toggle).not.toBeChecked();
    await toggle.focus();
    await toggle.press("Space");
    await expect(toggle).toBeChecked();
    await dialog.getByRole("button", {name: "Save", exact: true}).click();
    await expect(dialog).toHaveCount(0);
    await expect
      .poll(async () =>
        (await seed.ref.get()).get("userPreferences.allowEmailContact")
      )
      .toBe(true);
    await page.reload();
    await profile.click();
    await expect(toggle).toBeChecked();
  } finally {
    await seed.ref.delete();
  }
});

test("custom color is keyboard reachable, restores and only clears its own theme", async ({
  page,
  baseURL
}) => {
  await setup(page, baseURL);
  const seed = await account();
  try {
    await page.setViewportSize({width: 320, height: 568});
    await page.goto("/");
    await provider(page, seed.email);
    await verifyProfile(page, seed);
    const profile = page.getByRole("button", {name: "Profile", exact: true});
    await profile.click();
    const dialog = page.getByRole("dialog", {name: "Profile"});
    const theme = dialog.getByRole("combobox", {name: "Theme"});
    const color = dialog.getByLabel("Theme color");
    await theme.selectOption("custom");
    await theme.focus();
    await page.keyboard.press("Tab");
    await expect(color).toBeFocused();
    await expect(dialog.locator("button input")).toHaveCount(0);
    await color.fill("#ffffff");
    await expect(color).toHaveValue("#ffffff");
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("customColor")))
      .toBe("#ffffff");
    await page.reload();
    await profile.click();
    await expect(theme).toHaveValue("custom");
    await expect(color).toHaveValue("#ffffff");
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.body.style.getPropertyValue("--color-primary-700")
        )
      )
      .toMatch(/^#[0-9a-f]{6}$/);
    await theme.selectOption("pink");
    await expect(color).toHaveCount(0);
    expect(
      await page.evaluate(() =>
        document.body.style.getPropertyValue("--color-primary-700")
      )
    ).toBe("");
    await page.keyboard.press("Escape");
    await page.getByRole("button", {name: "Log out", exact: true}).click();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("customColor")))
      .toBeNull();
    await expect(page.locator("body")).toHaveClass(/theme-blue/);
  } finally {
    await seed.ref.delete();
  }
});

test("a failed rating keeps its half-heart selection and contact retries send only the message", async ({
  page,
  baseURL
}) => {
  await setup(page, baseURL);
  const seed = await account();
  try {
    await page.goto("/");
    await provider(page, seed.email);
    await verifyProfile(page, seed);
    await page.setViewportSize({width: 320, height: 568});
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.name));
    const requests: Array<{authorized: boolean; data: unknown}> = [];
    await page.route("**/api/sendEmail", (route) => {
      const req = route.request();
      requests.push({
        authorized: /^Bearer .+/.test(req.headers().authorization ?? ""),
        data: req.postDataJSON()
      });
      return route.fulfill({
        status: requests.length === 1 ? 503 : 200,
        json: {}
      });
    });
    await page.getByRole("button", {name: "Feedback", exact: true}).click();
    const dialog = page.getByRole("dialog", {name: "Feedback"});
    const send = dialog.getByRole("button", {name: "Send feedback"});
    await expect(send).toBeDisabled();
    await expect(dialog.getByRole("radio")).toHaveCount(10);
    const half = dialog.getByRole("radio", {name: /^2\.5 \//});
    await half.check();
    await half.press("ArrowRight");
    await expect(dialog.getByRole("radio", {name: /^3 \//})).toBeChecked();
    await page.keyboard.press("ArrowLeft");
    await expect(half).toBeChecked();
    const data = (await seed.ref.get()).data()!;
    await seed.ref.delete();
    await send.click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(half).toBeChecked();
    await seed.ref.set(data);
    await send.click();
    const contact = page.getByRole("dialog", {name: /We are sorry/i});
    await expect(
      contact.getByRole("heading", {name: /We are sorry/i})
    ).toBeVisible();
    expect((await seed.ref.get()).get("rating")).toBe(2.5);
    const submit = contact.getByRole("button", {name: "Send message"});
    const message = contact.getByRole("textbox", {name: "Comments"});
    await message.fill("   ");
    await expect(submit).toBeDisabled();
    await message.fill("  Reduce delay  ");
    await submit.click();
    await expect(contact.getByRole("alert")).toBeVisible();
    await expect(message).toHaveValue("  Reduce delay  ");
    await submit.click();
    await expect(contact).toHaveCount(0);
    expect(requests).toEqual(
      Array(2).fill({authorized: true, data: {message: "Reduce delay"}})
    );
    await page.getByRole("button", {name: "Contact", exact: true}).click();
    await expect(page.getByRole("textbox", {name: "Comments"})).toHaveValue("");
    expect(errors).toEqual([]);
  } finally {
    await seed.ref.delete();
  }
});

test("the previous footer saves the same rating without asking for contact on high scores", async ({
  page,
  baseURL
}) => {
  await setup(page, baseURL);
  const seed = await account();
  try {
    await page.goto("/");
    await provider(page, seed.email);
    await verifyProfile(page, seed);
    await page.goto("/legacy");
    await page.getByRole("button", {name: "Feedback", exact: true}).click();
    const dialog = page.getByRole("dialog", {name: "Feedback"});
    await dialog.getByRole("radio", {name: /^5 \//}).check();
    await dialog.getByRole("button", {name: "Send feedback"}).click();
    await expect(dialog).toHaveCount(0);
    expect((await seed.ref.get()).get("rating")).toBe(5);
    await expect(page.getByRole("textbox", {name: "Comments"})).toHaveCount(0);
  } finally {
    await seed.ref.delete();
  }
});

test("the analytics dashboard verifies permissions and shows bounded room cohorts without mixing accounts", async ({
  page,
  baseURL
}) => {
  await setup(page, baseURL);
  const profile = await account();
  const db = getTestAdminFirestore();
  const auth = getTestAdminAuth();
  const pageErrors: string[] = [];
  page.on("pageerror", (error) =>
    pageErrors.push(error.name + ": " + error.message)
  );
  const stamp = new Date(2036, 1, 29, 13);
  const rows = [[], [2], [2, 3]].map((counts, index) => ({
    ref: db.collection("rooms").doc(),
    value: {
      name: "Fixture " + index,
      owner: "Local",
      created: stamp,
      ...(index !== 0
        ? {
            removed: new Date(stamp.getTime() + 30000),
            firstRivalMs: index === 1 ? 5000 : 121000
          }
        : {}),
      maxUsersConnected: 3,
      withPassword: false,
      gamesPlayed: counts.map((numberOfUsers) => ({
        numberOfUsers,
        maxClicks: 7,
        timer: 5
      }))
    }
  }));
  const extra = [
    {maxUsersConnected: 1, maxUsersConfigured: 8, removed: "bad"},
    {firstRivalMs: 0, removed: new Date(2036, 1, 27, 12)},
    {maxUsersConfigured: 8}
  ].map((attendance, index) => ({
    ref: db.collection("rooms").doc(),
    value: {
      name: "Attendance " + index,
      owner: "Local",
      created: new Date(2036, 1, 27, 13),
      withPassword: false,
      gamesPlayed: [],
      ...attendance
    }
  }));
  const records = [
    ...rows,
    ...extra,
    {
      ref: db.collection("rooms").doc(),
      value: {
        ...rows[1].value,
        created: new Date(2036, 1, 26, 13),
        removed: new Date(2036, 1, 26, 13, 0, 30)
      }
    }
  ];
  const range = "/admin?start=2036-02-29&end=2036-02-29";
  let uid: string | undefined;
  try {
    await page.goto("/");
    await provider(page, profile.email);
    await verifyProfile(page, profile);
    const denied = page.waitForResponse(
      (res) => res.url().endsWith("/api/admin/session") && res.status() === 403
    );
    await page.goto(range);
    await denied;
    await expect(page).toHaveURL(new URL("/", baseURL).href);
    const accountRecord = await auth.getUserByEmail(profile.email);
    uid = accountRecord.uid;
    await auth.setCustomUserClaims(uid, {clickBattleAdmin: true});
    await page.getByRole("button", {name: "Log out"}).click();
    await provider(page, profile.email);
    await verifyProfile(page, profile);
    await Promise.all(records.map((r) => r.ref.set(r.value)));

    await page.route("**/api/admin/session", (route) => route.abort(), {
      times: 1
    });
    await page.goto(range);
    await expect(
      page.getByText("Could not verify admin access.")
    ).toBeVisible();
    await expect(page.getByText("Room analytics")).toHaveCount(0);
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      "**/api/admin/session",
      async (route) => {
        await blocked;
        await route.abort().catch(() => undefined);
      },
      {times: 1}
    );
    try {
      const pending = page.waitForRequest("**/api/admin/session");
      await page.getByRole("button", {name: "Try again"}).click();
      await pending;
      await expect(
        page.getByText("Could not verify admin access.")
      ).toBeHidden();
      await expect(
        page.getByText("Could not verify admin access.")
      ).toBeVisible({timeout: 17000});
      await expect(page.getByText("Room analytics")).toHaveCount(0);
    } finally {
      release();
    }
    await page.getByRole("button", {name: "Try again"}).click();
    const metrics = page.getByRole("region", {name: "Room metrics"});
    await expect(metrics).toContainText("2 of 3 saved rooms finished a game", {
      timeout: 20000
    });
    await expect(metrics).toContainText("66.7%");
    await expect(metrics).toContainText(
      "1 of 2 rooms with a result had a rematch"
    );
    await expect(metrics).toContainText("50%");
    await expect(metrics).toContainText("2 exits measured, 1 unconfirmed");
    await expect(
      page.getByRole("region", {name: "Time to first opponent"})
    ).toContainText(
      "1 of 2 recorded arrivals (50%) within two minutes. Median wait 63 s."
    );
    await expect(
      page.getByText(/Measured in 2 of 3 saved rooms\. 1 room excluded\./)
    ).toBeVisible();
    const unplayed = page.getByRole("region", {
      name: "Rooms without a completed game"
    });
    await expect(page.getByRole("img", {name: "Rooms vs games"})).toBeVisible();
    await expect(page.getByRole("img", {name: "Player density"})).toBeVisible();
    await expect(
      page.getByRole("img", {name: "Classic game data"})
    ).toBeVisible();
    const showDaily = page.getByRole("button", {
      name: "Show data for Rooms vs games"
    });
    const daily = page.getByRole("table", {name: "Rooms vs games"});
    await expect(showDaily).toHaveAttribute("aria-expanded", "false");
    await expect(daily).toHaveCount(0);
    await showDaily.press("Enter");
    await expect(daily).toBeVisible();
    await expect(daily.getByRole("cell")).toHaveText(["3", "3", "1"]);
    await expect(daily.getByRole("columnheader")).toHaveText([
      "Category",
      "Saved rooms",
      "Games played",
      "Rooms with a rematch"
    ]);
    await page
      .getByRole("button", {name: "Hide data for Rooms vs games"})
      .press("Space");
    await expect(daily).toHaveCount(0);
    await showDaily.click();
    const fixture = page.getByRole("row").filter({hasText: "Fixture 0"});
    await expect(fixture.getByRole("cell").nth(2)).toHaveText("3");
    await expect(fixture.getByRole("cell").nth(3)).toHaveText("—");
    await expect(
      page.getByText("Limit recorded in 0 of 3 saved rooms.")
    ).toBeVisible();
    await expect(unplayed).toContainText("1 of 3 saved rooms");
    await expect(unplayed.locator("dd")).toHaveText(["0", "1", "0"]);
    const attendanceType = await unplayed.evaluate(async (panel) => {
      await document.fonts.ready;
      const family = (name: string) =>
        name.split(",")[0].replace(/["']/g, "").trim();
      const handjet = family(
        getComputedStyle(document.documentElement).getPropertyValue(
          "--font-handjet"
        )
      );
      const parts = panel.querySelectorAll("h2,p,dt,dd");
      return {
        loaded:
          !!handjet &&
          Array.from(document.fonts).some(
            (font) =>
              font.status === "loaded" && family(font.family) === handjet
          ),
        mismatches: Array.from(parts)
          .filter(
            (node) => family(getComputedStyle(node).fontFamily) !== handjet
          )
          .map((node) => node.tagName)
      };
    });
    expect(attendanceType).toEqual({loaded: true, mismatches: []});
    await expect(metrics).toContainText("0.5 min");
    await expect(
      page.getByRole("row").filter({hasText: "Fixture"})
    ).toHaveCount(3);
    for (const [width, height] of [
      [320, 568],
      [1366, 768]
    ]) {
      await page.setViewportSize({width, height});
      if (width === 320) {
        const records = page.getByRole("region", {name: "Room records"});
        await records.press("ArrowRight");
        await expect
          .poll(() => records.evaluate((el) => el.scrollLeft))
          .toBeGreaterThan(0);
      }
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
    }
    await page.getByRole("button", {name: "Previous period"}).click();
    await expect(page.getByLabel("From", {exact: true})).toHaveValue(
      "2036-02-28"
    );
    await expect(metrics).toContainText("0 of 0 saved rooms finished a game");
    await expect(page.getByText("No rooms match this range.")).toBeVisible();
    await expect(daily).toHaveCount(0);
    await expect(showDaily).toHaveCount(0);
    await expect(page.getByRole("img", {name: "Rooms vs games"})).toHaveCount(
      0
    );
    await expect(
      page.getByText("No timed arrivals for this period.")
    ).toBeVisible();
    await expect(unplayed).toContainText("No saved rooms in this period.");
    await expect(unplayed.locator("dd")).toHaveCount(0);
    await page.getByRole("button", {name: "Previous period"}).click();
    const missing = page.getByRole("row").filter({hasText: "Attendance 2"});
    await expect(missing.getByRole("cell").nth(2)).toHaveText("—");
    await expect(missing.getByRole("cell").nth(3)).toHaveText("8");
    await expect(
      page.getByText("Limit recorded in 2 of 3 saved rooms.")
    ).toBeVisible();
    await expect(metrics).toContainText("0 exits measured, 3 unconfirmed");
    await showDaily.click();
    await expect(daily.getByRole("cell")).toHaveText(["3", "0", "0"]);
    await expect(page.getByRole("img", {name: "Room capacity"})).toBeVisible();
    await expect(page.getByRole("img", {name: "Player density"})).toHaveCount(
      0
    );
    await expect(
      page
        .getByRole("row")
        .filter({hasText: "Attendance"})
        .getByText("Unconfirmed")
    ).toHaveCount(3);
    const arrivals = page.getByRole("region", {name: "Time to first opponent"});
    await expect(arrivals).toContainText(
      "1 of 1 recorded arrival (100%) within two minutes. Median wait 0 s."
    );
    await expect(arrivals).toContainText(
      "Measured in 1 of 3 saved rooms. 2 rooms excluded."
    );
    await expect(unplayed).toContainText("3 of 3 saved rooms");
    await expect(unplayed.locator("dd")).toHaveText(["1", "1", "1"]);
    await page.getByRole("button", {name: "Previous period"}).click();
    await expect(arrivals).toContainText(
      "Measured in 1 of 1 saved room. 0 rooms excluded."
    );
    await expect(metrics).toContainText("1 of 1 saved room finished a game");
    await expect(metrics).toContainText(
      "0 of 1 room with a result had a rematch"
    );
    await expect(metrics).toContainText("1 exit measured, 0 unconfirmed");
    await expect(metrics).toContainText("1 of 1 game with recorded counts");
    await expect(page.getByText("1 row", {exact: true})).toBeVisible();
    await expect(unplayed).toContainText("Every saved room finished a game.");
    await expect(unplayed.locator("dd")).toHaveCount(0);
    await page.getByRole("button", {name: "28 days"}).click();
    await expect(page).not.toHaveURL(/2036/);
    await page.goto("/admin?start=2036-02-30");
    await expect(page.getByText(/Invalid dates/)).toBeVisible();
    const other = await page.context().newPage();
    await other.goto("/");
    await other.getByRole("button", {name: "Log out"}).click();
    await expect(page).toHaveURL(new URL("/", baseURL).href);
    await expect(page.getByText("Room analytics")).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  } finally {
    await Promise.all(records.map((r) => r.ref.delete()));
    await profile.ref.delete();
    // Deleting a linked OAuth user leaves a dangling provider entry in the
    // local Auth emulator. Revoke the claim and let emulator shutdown drop the fixture.
    if (uid) await auth.setCustomUserClaims(uid, null);
  }
});

test("a duplicated legacy email never signs in to an arbitrary profile", async ({
  page,
  baseURL
}) => {
  await setup(page, baseURL);
  const first = await account();
  const duplicate = await getTestAdminFirestore()
    .collection("users")
    .add({username: "other" + unique(), email: first.email});
  try {
    await page.goto("/");
    await provider(page, first.email);
    await expect(
      page.getByText("Couldn't sign in. Please try again.")
    ).toBeVisible({timeout: 15000});
    await expect(
      page.getByRole("button", {name: "Profile", exact: true})
    ).toBeHidden();
    for (const doc of [first.ref, duplicate]) {
      expect((await doc.get()).data()).not.toHaveProperty("lastLogin");
    }
  } finally {
    await first.ref.delete();
    await duplicate.delete();
  }
});
