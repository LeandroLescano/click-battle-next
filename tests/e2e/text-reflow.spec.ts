import {expect, test, type Page} from "@playwright/test";

test.use({viewport: {width: 320, height: 640}});

async function enlarge(page: Page, path: string) {
  await page.goto(path);
  // Simulate a larger default text size without changing the CSS viewport.
  await page.addStyleTag({content: "html { font-size: 32px !important; }"});
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

async function fits(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const root = document.documentElement;
        return root.scrollWidth - root.clientWidth;
      })
    )
    .toBeLessThanOrEqual(1);
}

for (const locale of ["es-AR", "pt-BR", "en-US"]) {
  test.describe(locale, () => {
    test.use({locale});

    test("larger text keeps guest controls, rules and languages in reach", async ({
      page
    }) => {
      for (const path of ["/", "/how-to-play"]) {
        await enlarge(page, path);
        const trigger = page.locator(".language-menu");
        await expect(trigger).toBeEnabled();
        await fits(page);
        await trigger.click();
        const items = page.getByRole("menuitem");
        await expect(items).toHaveCount(3);
        await fits(page);
        const bounds = await items.first().boundingBox();
        expect(bounds?.x).toBeGreaterThanOrEqual(0);
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
        if (path === "/") {
          const guest = page.locator(".guest-entry input").first();
          await guest.fill("MaxFont");
          await expect(guest).toHaveValue("MaxFont");
          await fits(page);
        }
      }
    });

    test("larger text leaves space for both rankings and legacy access", async ({
      page
    }) => {
      for (const path of ["/ranking", "/legacy/ranking"]) {
        await enlarge(page, path);
        const list = page.locator(".click-master-list");
        await expect(list).toBeVisible();
        await fits(page);
        const checkList = async () => {
          await list.scrollIntoViewIfNeeded();
          const box = await list.evaluate((el) => {
            // A short empty state can be smaller than a scrollable result.
            const area = el.getBoundingClientRect();
            let top = area.top;
            let bottom = area.bottom;
            for (
              let parent = el.parentElement;
              parent;
              parent = parent.parentElement
            ) {
              if (
                ["hidden", "clip"].includes(getComputedStyle(parent).overflowY)
              ) {
                const bounds = parent.getBoundingClientRect();
                top = Math.max(top, bounds.top);
                bottom = Math.min(bottom, bounds.bottom);
              }
            }
            return {
              visible: bottom - top,
              needed: Math.min(el.scrollHeight, 180),
              overflow: el.scrollWidth - el.clientWidth
            };
          });
          expect(box.visible).toBeGreaterThan(72);
          expect(box.visible).toBeGreaterThanOrEqual(box.needed - 1);
          expect(box.overflow).toBeLessThanOrEqual(1);
        };
        await checkList();
        if (path === "/legacy/ranking") {
          await page.setViewportSize({width: 640, height: 360});
          await fits(page);
          await checkList();
        }
        if (path === "/ranking") {
          const tabs = page.getByRole("tab");
          await expect(tabs.first()).toBeEnabled();
          await tabs.first().focus();
          await expect(tabs.first()).toBeFocused();
          await page.keyboard.press("ArrowRight");
          await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
          await checkList();
          await fits(page);
          await tabs.last().press("ArrowUp");
          await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
        }
      }
    });
  });
}
