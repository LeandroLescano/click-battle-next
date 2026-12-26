import {expect, test} from "@playwright/test";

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
  test(
    "serves one document, one viewport and respects the ad policy on " + path,
    async ({request, baseURL}) => {
      const local =
        baseURL &&
        ["localhost", "127.0.0.1"].includes(new URL(baseURL).hostname);
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      const markup = await res.text();
      expect(markup, path).not.toMatch(
        /data-dgst="\d+"|data-msg="[^"]*(?:document is not defined|server rendering errored)|\$RX\(\s*"/i
      );
      expect(markup.match(/<html\b[^>]*>/g), path).toHaveLength(1);
      expect(markup, path).toMatch(/<html\b[^>]*dir="ltr"/);
      expect(markup.match(/<meta\b[^>]*name="viewport"/g), path).toHaveLength(
        1
      );
      if (local || !["/", "/ranking"].includes(path))
        expect(markup, path).not.toMatch(
          /<script[^>]*src="https:\/\/pagead2\.googlesyndication\.com/
        );
      if (path.startsWith("/legacy") || path.startsWith("/game/")) {
        expect(markup, path).toMatch(/<meta[^>]*name="robots"[^>]*noindex/);
      }
    }
  );
}

test("missing legacy paths return HTTP 404 with a usable way home", async ({
  page
}) => {
  const res = await page.goto("/legacy/no-such-page");
  expect(res?.status()).toBe(404);
  const back = page.getByRole("link", {name: "Back to home"});
  await expect(back).toHaveAttribute("href", "/");
});

test("explains anonymous results, voluntary ranking and ad choices before hydration", async ({
  request
}) => {
  for (const [language, heading] of [
    ["en-US", "Privacy Policy"],
    ["es-AR", "Tus datos al jugar"],
    ["pt-BR", "Seus dados no jogo"]
  ]) {
    const response = await request.get("/about/privacy-policy", {
      headers: {"accept-language": language, cookie: ""}
    });
    expect(response.status()).toBe(200);
    const html = (await response.text()).split("<body")[1];
    expect(html).toContain(">" + heading + "</h1>");
    expect(html).toContain('href="/"');
    expect(html).toContain('href="https://myadcenter.google.com/"');
    expect(html).toContain(
      'href="https://policies.google.com/technologies/partner-sites"'
    );
    expect(html).toContain("anonymous account ID");
    expect(html).toContain("public Reaction ranking");
    expect(html).toContain("Sharing is off by default.");
    expect(html).not.toContain("[Turso]");
    expect(html).not.toContain("do not store guest user data");
  }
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
