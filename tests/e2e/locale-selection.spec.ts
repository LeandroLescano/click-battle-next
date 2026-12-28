import {expect, test} from "@playwright/test";

test("only a supported language cookie takes precedence over the browser", async ({
  request
}) => {
  for (const [saved, browser, expected] of [
    ["unknown", "es-AR", "es"],
    ["", "PT-BR,en;q=0.2", "pt"],
    ["es-AR", "en-US", "es"],
    ["pt-BR", "es-AR", "pt"],
    ["pr", "es", "pt"],
    ["EN", "pt-BR", "en"],
    ["esinvalid", "pt-PT", "pt"],
    ["", "fr,es;q=0", "en"],
    ["es", "pt-BR", "es"]
  ]) {
    const response = await request.get("/how-to-play", {
      headers: {"accept-language": browser, cookie: `i18next=${saved}`}
    });
    expect(response.status()).toBe(200);
    expect
      .soft(
        (await response.text()).match(/<html[^>]+lang="([^"]+)"/)?.[1],
        `cookie ${saved} and browser ${browser}`
      )
      .toBe(expected);
  }
});

test("changing language updates page metadata and preserves an unfinished guest name", async ({
  page
}) => {
  await page.goto("/");
  const field = page.getByRole("textbox", {name: "Username"});
  await field.fill("LunaVerde");
  const title = await page.title();
  const originalDescription = await page
    .locator('meta[name="description"]')
    .getAttribute("content");
  const selector = page.getByRole("button", {name: /English/});
  await selector.click();
  await page.getByRole("menuitem", {name: "Español"}).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("button", {name: /Español/})).toBeFocused();
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute(
    "content",
    "es_AR"
  );
  await expect(page).not.toHaveTitle(title);
  const spanishTitle = await page.title();
  await expect(page.locator('meta[name="description"]')).not.toHaveAttribute(
    "content",
    originalDescription!
  );
  await expect(
    page.getByRole("textbox", {name: "Nombre de usuario"})
  ).toHaveValue("LunaVerde");
  await expect(page).toHaveURL("/");
  await page.reload();
  await expect(page).toHaveTitle(spanishTitle);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await page.getByRole("button", {name: /Español/}).click();
  await page.getByRole("menuitem", {name: "Português"}).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt");
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute(
    "content",
    "pt_BR"
  );
  await expect(
    page.getByRole("textbox", {name: "Nome de usuário"})
  ).toBeVisible();
  await page.getByRole("button", {name: /Português/}).click();
  await page.getByRole("menuitem", {name: "English"}).click();
  await expect(page).toHaveTitle(title);
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute(
    "content",
    "en_US"
  );
});

test("back navigation keeps translated titles and sharing text in sync", async ({
  page
}) => {
  await page.goto("/how-to-play");
  const originalTitle = await page.title();
  await page.getByRole("button", {name: /English/}).click();
  await page.getByRole("menuitem", {name: "Español"}).click();
  await expect(page).not.toHaveTitle(originalTitle);
  const translated = await page.title();
  const description = await page
    .locator('meta[name="description"]')
    .getAttribute("content");
  expect(description).toBeTruthy();
  await page.getByRole("link", {name: "Abrir lobby"}).click();
  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", {name: "Jugá como invitado"})
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL("/how-to-play");
  await expect(page).toHaveTitle(translated);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("link", {name: "Abrir lobby"})).toBeVisible();
  for (const [name, value] of [
    ['property="og:title"', translated],
    ['name="twitter:title"', translated],
    ['name="description"', description!],
    ['property="og:description"', description!],
    ['name="twitter:description"', description!],
    ['property="og:locale"', "es_AR"]
  ]) {
    await expect(page.locator(`meta[${name}]`)).toHaveAttribute(
      "content",
      value
    );
  }
});
