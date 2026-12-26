import assert from "node:assert/strict";
import test from "node:test";

import {
  isProductionSite,
  measurementParams,
  measurementUrl
} from "../../lib/analytics/measurement.ts";

const origin = "https://www.click-battle.com.ar";

test("measurement does not start on previews, the sandbox or localhost", () => {
  assert.equal(isProductionSite("production", new URL(origin).host), true);
  assert.equal(isProductionSite("preview", new URL(origin).host), false);
  for (const host of [
    "localhost:3000",
    "sandbox.click-battle.com.ar",
    "dev.click-battle.com.ar",
    null
  ]) {
    assert.equal(isProductionSite("production", host), false);
  }
});

test("scrubs invitation, room identifiers and private query strings from event URLs", () => {
  assert.equal(
    measurementUrl(origin + "/game/room-id?invite=1&pwd=test#other"),
    origin + "/game"
  );
  assert.equal(
    measurementUrl(origin + "/legacy/game/room-id?pwd=test"),
    origin + "/legacy/game"
  );
  assert.equal(
    measurementUrl(origin + "/?entry_point=click_speed_test&pwd=test"),
    origin + "/?entry_point=click_speed_test"
  );
  assert.equal(
    measurementUrl("https://example.org/path?foo=1"),
    "https://example.org"
  );
  assert.equal(measurementUrl(""), "");
});

test("excludes identities and player objects while keeping aggregate gameplay and ad metrics", () => {
  assert.deepEqual(
    measurementParams({
      username: "Private",
      email: "someone@example.org",
      ipAddress: "192.0.2.1",
      roomId: "a",
      users: [{username: "Private"}],
      date: new Date(),
      possiblePos: NaN,
      unknown: "data",
      isRematch: true,
      adEvent: "filled",
      gameMode: "reaction"
    }),
    {isRematch: 1, adEvent: "filled", gameMode: "reaction"}
  );
  assert.deepEqual(measurementParams({users: 2, viaInvite: false, clicks: 0}), {
    users: 2,
    viaInvite: 0,
    clicks: 0
  });
});
test("keeps public pages and safe attribution but excludes user info, nested URLs, private paths and arbitrary parameters", () => {
  assert.equal(
    measurementUrl(
      "https://username:secret@www.click-battle.com.ar/how-to-play?email=a@b.com&utm_medium=organic&utm_source=newsletter&utm_campaign=red+team&utm_term=a@b.com&next=/game/test#pwd=test"
    ),
    origin +
      "/how-to-play?utm_source=newsletter&utm_medium=organic&utm_campaign=red+team"
  );
  assert.equal(
    measurementUrl(origin + "/unknown/name@example.org?key=value"),
    origin + "/404"
  );
  assert.equal(
    measurementUrl(origin + "/ranking?entry_point=private"),
    origin + "/ranking"
  );
  assert.equal(measurementUrl("mailto:foo@example.org"), "");
  assert.equal(measurementUrl("garbage"), "");
});
