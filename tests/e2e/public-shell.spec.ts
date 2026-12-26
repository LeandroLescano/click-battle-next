import {expect, test} from "@playwright/test";

test("serves one document, one viewport and no ad script on non-ad pages", async ({
  request,
  baseURL
}) => {
  const local =
    baseURL && ["localhost", "127.0.0.1"].includes(new URL(baseURL).hostname);
  for (const path of [
    "/",
    "/click-speed-test",
    "/how-to-play",
    "/ranking",
    "/about/privacy-policy",
    "/about/terms-of-service",
    "/game/test-id",
    "/legacy",
    "/legacy/game/test-id",
    "/legacy/ranking"
  ]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    const markup = await res.text();
    expect(markup, path).not.toMatch(
      /data-dgst="\d+"|data-msg="[^"]*(?:document is not defined|server rendering errored)|\$RX\(\s*"/i
    );
    expect(markup.match(/<html\b[^>]*>/g), path).toHaveLength(1);
    expect(markup, path).toMatch(/<html\b[^>]*dir="ltr"/);
    expect(markup.match(/<meta\b[^>]*name="viewport"/g), path).toHaveLength(1);
    if (local || !["/", "/ranking"].includes(path))
      expect(markup, path).not.toMatch(
        /<script[^>]*src="https:\/\/pagead2\.googlesyndication\.com/
      );
    if (path.startsWith("/legacy") || path.startsWith("/game/")) {
      expect(markup, path).toMatch(/<meta[^>]*name="robots"[^>]*noindex/);
    }
  }
});

test("missing legacy paths return HTTP 404 with a usable way home", async ({
  page
}) => {
  const res = await page.goto("/legacy/no-such-page");
  expect(res?.status()).toBe(404);
  const back = page.getByRole("link", {name: "Back to home"});
  await expect(back).toHaveAttribute("href", "/");
});

test("honors browser languages and existing language cookies on the initial document", async ({
  request
}) => {
  for (const [accept, cookie, lang] of [
    ["es-AR", "", "es"],
    ["en-US", "", "en"],
    ["pt-BR,pt;q=0.9,en-US;q=0.8", "", "pt"],
    ["en-US", "i18next=pr", "pt"],
    ["pt-PT", "i18next=es", "es"],
    ["de-DE", "", "en"]
  ]) {
    const response = await request.get("/how-to-play", {
      headers: {"accept-language": accept, cookie}
    });
    const html = await response.text();
    expect(
      html.match(/<html[^>]+lang="([^"]+)"/)?.[1],
      accept + " " + cookie
    ).toBe(lang);
    if (lang === "pt") expect(html).toContain("pt_BR");
  }
});
