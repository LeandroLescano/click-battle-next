import assert from "node:assert/strict";
import test from "node:test";

import {
  createPageObserver,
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

test("the first view keeps marketing attribution and strips the external referrer", () => {
  const observe = createPageObserver();
  const source = "https://source.example/invite/id?name=hidden";
  const view = observe(
    origin + "/how-to-play?utm_campaign=red+team&email=private#hash",
    source
  );
  assert.deepEqual(view, {
    changed: true,
    details: {
      page_location: origin + "/how-to-play?utm_campaign=red+team",
      page_referrer: "https://source.example",
      page_title: "How to play"
    }
  });
  for (const suffix of ["", "#part", "?pwd=test", "?utm_source=modal"]) {
    const repeated = observe(origin + "/how-to-play" + suffix, source);
    assert.equal(repeated.changed, false);
    assert.deepEqual(repeated.details, view.details);
  }
  const lobby = observe(origin + "/", source);
  assert.equal(lobby.details.page_referrer, view.details.page_location);
  assert.equal(lobby.details.page_title, "Click Battle | Play online");
  assert.equal(
    observe(origin + "/how-to-play", source).details.page_referrer,
    origin + "/"
  );
});

test("successive rooms are separate screens but their identifiers never enter event data", () => {
  const observe = createPageObserver();
  const first = observe(
    origin + "/game/blue-id?pwd=test",
    origin + "/legacy/game/old-id?invite=1"
  );
  const repeat = observe(origin + "/game/blue-id?other=1", "");
  const second = observe(origin + "/game/red-id", "");
  assert.deepEqual(
    [first.changed, repeat.changed, second.changed],
    [true, false, true]
  );
  assert.equal(first.details.page_location, origin + "/game");
  assert.equal(first.details.page_referrer, origin + "/legacy/game");
  assert.equal(second.details.page_referrer, origin + "/game");
  assert.equal(second.details.page_location, origin + "/game");
  assert.doesNotMatch(
    JSON.stringify([first, repeat, second]),
    /blue-id|red-id|old-id|pwd=|invite=|other=/
  );
  const unknown = observe(origin + "/user/name@example.org", "");
  assert.equal(unknown.details.page_location, origin + "/404");
  assert.equal(unknown.details.page_referrer, origin + "/game");
  assert.equal(unknown.details.page_title, "Click Battle");
});

test("a new document starts its own view and treats local test locations like deployed routes", () => {
  const local = "http://localhost:4101";
  for (let i = 0; i < 2; i++) {
    const first = createPageObserver()(
      local + "/click-speed-test",
      local + "/game/hidden",
      local
    );
    assert.equal(first.changed, true);
    assert.equal(first.details.page_location, local + "/click-speed-test");
    assert.equal(first.details.page_referrer, local + "/game");
  }
});
