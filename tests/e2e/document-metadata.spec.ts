import {expect, test} from "@playwright/test";

import {SITE_ORIGIN} from "../../lib/seo/config";
import {SEO_ROUTES, INDEXABLE_ROUTE_KEYS} from "../../lib/seo/routes";

const agents = {
  google:
    "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X) AppleWebKit/537.36 Chrome/140 Mobile (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  web: "Mozilla/5.0 Chrome/140",
  social: "Twitterbot/1.0"
};
for (const [agent, ua] of Object.entries(agents)) {
  test(
    "canonical and social metadata are in the raw HTML head for " + agent,
    async ({request}) => {
      for (const key of INDEXABLE_ROUTE_KEYS) {
        const route = SEO_ROUTES[key];
        const response = await request.get(route.path, {
          headers: {"user-agent": ua, "accept-language": "en-US"}
        });
        expect(response.status(), route.path).toBe(200);
        const raw = await response.text();
        const head = raw.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
        const canonical =
          /<link\b(?=[^>]*rel="canonical")[^>]*href="([^"]+)"/gi;
        const matches = Array.from(head.matchAll(canonical));
        expect(head, route.path).toMatch(
          /<link\b(?=[^>]*rel="icon")(?=[^>]*sizes="256x256")[^>]*href="\/icon-256\.png"/i
        );
        expect(raw.match(canonical), route.path).toHaveLength(1);
        expect(matches, route.path).toHaveLength(1);
        expect(new URL(matches[0][1]).href).toBe(
          new URL(route.canonicalPath, SITE_ORIGIN).href
        );
        expect(head, route.path).toMatch(/<title>[^<]+<\/title>/);
        expect(head, route.path).toMatch(
          /<meta name="description" content="[^"]+"/
        );
        expect(head, route.path).toMatch(
          /<meta property="og:title" content="[^"]+"/
        );
        expect(head.match(/name="viewport"/g), route.path).toHaveLength(1);
      }
    }
  );
}

for (const timezoneId of [
  "UTC",
  "America/Argentina/Buenos_Aires",
  "America/Los_Angeles",
  "Asia/Tokyo"
]) {
  test(
    "ranking hydrates and reloads with a consistent timestamp in " + timezoneId,
    async ({browser, baseURL}) => {
      const context = await browser.newContext({
        timezoneId,
        baseURL,
        locale: "en-US",
        viewport: {width: 390, height: 844}
      });
      const origin = new URL(baseURL!).origin;
      await context.route("**/*", (route) =>
        new URL(route.request().url()).origin === origin
          ? route.continue()
          : route.abort()
      );
      const page = await context.newPage();
      const failures: string[] = [];
      page.on("pageerror", (error) => failures.push(error.message));
      page.on("console", (msg) => {
        if (
          msg.type() === "error" &&
          /hydration|hydrating|#418|did not match|server.rendered html/i.test(
            msg.text()
          )
        )
          failures.push(msg.text());
      });
      try {
        for (let pass = 0; pass < 2; pass++) {
          const response = pass
            ? await page.reload()
            : await page.goto("/ranking");
          const stamp = page.locator("time[datetime]").first();
          await expect(stamp).toBeVisible();
          // SSR can paint the timestamp before the player chunk has loaded.
          // Verify the hydrated controls before reloading the document.
          const classic = page.getByRole("tab", {name: /Speed Battle/});
          await expect(classic).toBeEnabled();
          const iso = await stamp.getAttribute("datetime");
          expect(iso).toMatch(/Z$/);
          const raw = await response!.text();
          expect(raw).toContain(iso);
          const text = await stamp.innerText();
          expect(text).toMatch(/\d\d\/\d\d\/\d{4} \d\d:\d\d:\d\d UTC/);
          expect(raw.replace(/<!--[\s\S]*?-->/g, "")).toContain(text);
        }
        expect(failures).toEqual([]);
      } finally {
        await context.close();
      }
    }
  );
}
