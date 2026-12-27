// Run immediately after a clean production build with no Firebase credentials.
// node --test tests/integration/ranking-build.test.mjs
import assert from "node:assert/strict";
import {once} from "node:events";
import {createServer} from "node:http";
import test from "node:test";

import next from "next";

test(
  "a build without Firebase credentials keeps public pages available",
  {timeout: 45000},
  async (t) => {
    Object.assign(process.env, {
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      SENTRY_ENABLED: "false",
      PROJECT_ID: "demo-click-battle-rules",
      PRIVATE_KEY: "invalid-test-credential",
      CLIENT_EMAIL: "test@example.invalid",
      FIRESTORE_EMULATOR_HOST: "127.0.0.1:1"
    });
    const app = next({dev: false, hostname: "127.0.0.1"});
    t.after(() => app.close());
    await app.prepare();
    const server = createServer(app.getRequestHandler());
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const checkInitialRetry = (html) =>
      assert.ok(
        /<button[^>]* disabled(?:=""|(?= |>))[^>]*>Try again<\/button>/.test(
          html
        ),
        "retry should wait for its event handler"
      );

    const base = "http://127.0.0.1:" + server.address().port;
    const get = async (path) => {
      const response = await fetch(base + path, {
        headers: {"Accept-Language": "en"},
        redirect: "manual",
        signal: AbortSignal.timeout(6500)
      });
      return {response, html: await response.text()};
    };
    for (const path of ["/", "/game/demo-room", "/admin"]) {
      await t.test(path + " offers solo play without Auth", async () => {
        const {response, html} = await get(path);
        assert.equal(response.status, 200);
        assert.ok(html.includes('role="alert"'));
        checkInitialRetry(html);
        assert.ok(html.includes('href="/click-speed-test"'));
        assert.ok(!html.includes("invalid-api-key"));
      });
    }

    for (const [path, status] of [
      ["/click-speed-test", 200],
      ["/how-to-play", 200],
      ["/about/privacy-policy", 200],
      ["/about/terms-of-service", 200],
      ["/game/bad%2Fid", 404],
      ["/not-a-click-battle-page", 404]
    ]) {
      await t.test(path + " returns " + status, async () => {
        const {response, html} = await get(path);
        assert.equal(response.status, status);
        if (status === 200)
          assert.ok(html.includes("<h1"), "missing page heading");
        assert.ok(!html.includes("invalid-api-key"));
      });
    }

    for (const path of [
      "/ranking",
      "/ranking?mode=reaction",
      "/legacy/ranking"
    ]) {
      await t.test(path, async () => {
        const {response: res, html} = await get(path);
        if (path === "/legacy/ranking" && [307, 308].includes(res.status)) {
          assert.equal(
            new URL(res.headers.get("location"), base).pathname,
            "/ranking"
          );
          return;
        }
        assert.equal(res.status, 200);
        assert.ok(html.includes('role="status"'), "missing unavailable notice");
        assert.ok(html.includes('aria-busy="false"'), "missing retry status");
        checkInitialRetry(html);
        assert.ok(
          !/app\/invalid-credential|invalid-test-credential|Failed to parse private key|test@example.invalid/.test(
            html
          )
        );
        assert.ok(!html.includes("pagead/js/adsbygoogle.js"));
      });
    }
  }
);
