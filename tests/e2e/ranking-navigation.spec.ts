import {expect, test} from "@playwright/test";

test("a ranking link remembers the mode across reloads without adding a history entry per tab", async ({
  page
}) => {
  await page.goto("/how-to-play");
  await page.goto("/ranking?utm_source=club&mode=reaction#scores");
  const classic = page.locator("#ranking-tab-classic-speed");
  const reaction = page.locator("#ranking-tab-reaction");
  await expect(reaction).toBeEnabled();
  await expect(reaction).toHaveAttribute("aria-selected", "true");
  await classic.click();
  await expect(page).toHaveURL(/\/ranking\?utm_source=club#scores$/);
  await expect(classic).toHaveAttribute("aria-selected", "true");
  await reaction.click();
  await expect(page).toHaveURL(
    /\/ranking\?utm_source=club&mode=reaction#scores$/
  );
  await page.reload();
  await expect(reaction).toBeEnabled();
  await expect(reaction).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(page).toHaveURL(/\/how-to-play$/);
});

test("unknown ranking modes default to Classic", async ({page}) => {
  await page.goto("/ranking?mode=unknown");
  await expect(page.locator("#ranking-tab-classic-speed")).toHaveAttribute(
    "aria-selected",
    "true"
  );
});
