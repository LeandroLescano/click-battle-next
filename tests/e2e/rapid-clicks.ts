import {expect, type Page} from "./fixtures";

// One browser task, before React has painted the disabled button.
export async function startAndClickRapidly(host: Page, player: Page) {
  await host.getByRole("button", {name: "Start!"}).click();
  const click = player.getByRole("button", {name: "Click", exact: true});
  await expect(click).toBeEnabled({timeout: 10000});
  await click.evaluate((button) => {
    for (let i = 0; i < 20; i++) (button as HTMLButtonElement).click();
  });
}
