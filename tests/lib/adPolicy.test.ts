import assert from "node:assert/strict";
import test from "node:test";

import {canServeAds, getAvailableAdWidth} from "../../lib/ads/placements.ts";

const production = {
  host: "www.click-battle.com.ar",
  deployment: "production",
  publisher: "ca-pub-0000000000000000",
  enabled: "true"
};

test("enables ads for the canonical production deployment only", () => {
  assert.equal(canServeAds(production), true);
  assert.equal(canServeAds({...production, enabled: undefined}), true);
  for (const deployment of [undefined, "development", "preview", "sandbox"]) {
    assert.equal(canServeAds({...production, deployment}), false);
  }
  for (const host of [
    null,
    "",
    "localhost:3000",
    "127.0.0.1",
    "dev.click-battle.com.ar",
    "sandbox.click-battle.com.ar",
    "project.vercel.app",
    "www.click-battle.com.ar.example.com"
  ]) {
    assert.equal(canServeAds({...production, host}), false);
  }
});

test("honors the ad kill switch and requires a configured publisher", () => {
  assert.equal(canServeAds({...production, enabled: "false"}), false);
  assert.equal(canServeAds({...production, publisher: ""}), false);
  assert.equal(canServeAds({...production, publisher: "  "}), false);
  assert.equal(canServeAds({...production, publisher: "test"}), false);
  assert.equal(
    canServeAds({
      ...production,
      publisher: production.publisher + "&query=true"
    }),
    false
  );
});

test("an oversized ad cannot make an undersized container look eligible", () => {
  assert.equal(getAvailableAdWidth(380, 384), 380);
  assert.equal(getAvailableAdWidth(384, 380), 380);
  assert.equal(getAvailableAdWidth(0, 149), 0);
  assert.equal(getAvailableAdWidth(256, 0), 0);
  assert.equal(getAvailableAdWidth(256, 256), 256);
});
