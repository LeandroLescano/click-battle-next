import type {Page} from "@playwright/test";

import {restrictToLocalEmulators} from "../e2e/auth.utils";
import {test, expect, getTestAdminFirestore} from "../e2e/fixtures";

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
    .click();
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
    await dialog.getByPlaceholder("Username").fill(username);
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
