import assert from "node:assert/strict";
import test from "node:test";

import {
  AD_PLACEMENTS,
  canServeAds,
  canShowSampleAd,
  getAvailableAdWidth
} from "../../lib/ads/placements.ts";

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

test("sample ads are isolated from the live host and real placements", () => {
  for (const host of [
    "click-battle-example.vercel.app",
    "localhost",
    "127.0.0.1"
  ]) {
    assert.equal(canShowSampleAd(host, "preview"), true);
    assert.equal(
      canServeAds({...production, host, deployment: "preview"}),
      false
    );
    for (const deployment of ["production", "development", "local", undefined])
      assert.equal(canShowSampleAd(host, deployment), false);
  }
  for (const host of [
    production.host,
    "dev.click-battle.com.ar",
    "preview.vercel.app.example.org"
  ])
    assert.equal(canShowSampleAd(host, "preview"), false);
});

test("only the desktop lobby reserves the taller fluid format", () => {
  const {homeRoomsDesktop, homeRoomsMobile, rankingBottomDesktop} =
    AD_PLACEMENTS;
  assert.equal(homeRoomsDesktop.height, 180);
  assert.equal(homeRoomsDesktop.format, "fluid");
  assert.equal(rankingBottomDesktop.height, 120);
  assert.equal(homeRoomsMobile.width, 149);
  assert.equal(homeRoomsMobile.height, 63);
});
