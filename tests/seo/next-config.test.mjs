import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {dirname} from "node:path";
import process from "node:process";
import test from "node:test";

const require = createRequire(import.meta.url);
const entry = require.resolve("../../next.config.js");

for (const enabled of [false, true]) {
  test(
    "loads Next config with Sentry " + (enabled ? "on" : "off"),
    async () => {
      const previous = process.env;
      const secret = "sentinel-never-expose";
      process.env = {
        ...previous,
        SENTRY_ENABLED: String(enabled),
        PRIVATE_KEY: secret,
        CLIENT_EMAIL: secret,
        REACT_APP_PASSWORD: secret,
        NEXT_TELEMETRY_DISABLED: "1"
      };
      delete process.env.SENTRY_AUTH_TOKEN;
      delete require.cache[entry];
      try {
        const config = require(entry);
        assert.equal(config.env.SENTRY_ENABLED, String(enabled));
      assert.equal(config.outputFileTracingRoot, dirname(entry));
        assert.equal(typeof config.webpack, "function");
        assert.equal(JSON.stringify(config.env).includes(secret), false);
        assert.ok(config.htmlLimitedBots.test("Googlebot"));
        assert.ok(config.htmlLimitedBots.test("Mozilla/5.0"));
        const headers = await config.headers();
        for (const source of ["/game/:path*", "/legacy/game/:path*"]) {
          assert.ok(
            headers.some(
              (rule) =>
                rule.source === source &&
                rule.headers.some(
                  (header) =>
                    header.key === "Referrer-Policy" &&
                    header.value === "no-referrer"
                )
            )
          );
        }
        if (!enabled) {
          const client = {resolve: {alias: {}}};
          config.webpack(client, {isServer: false});
          assert.equal(client.resolve.alias["@sentry/nextjs$"], false);
        }
      } finally {
        delete require.cache[entry];
        process.env = previous;
      }
    }
  );
}
