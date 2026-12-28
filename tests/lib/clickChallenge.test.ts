import assert from "node:assert/strict";
import test from "node:test";

import {
  clickChallengeUrl,
  readClickTarget
} from "../../lib/click-speed-test/challenge.ts";

test("a challenge keeps the existing site and only the new score", () => {
  const site = "https://www.click-battle.com.ar";
  for (const count of [0, 1, 9, 14, 123, 9999]) {
    const url = clickChallengeUrl(site + "/?name=test#pwd=private", count);
    assert.equal(url, site + "/click-speed-test#score=" + count);
    assert.equal(readClickTarget(new URL(url).hash), count);
  }
  for (const count of [-1, 0.1, 10000, Infinity, NaN])
    assert.equal(clickChallengeUrl(site, count), null);
});

test("other anchors and non-canonical numbers are ordinary visits", () => {
  for (const hash of [
    "",
    "#click-speed-test-guide",
    "#score=",
    "#score=12345",
    "#score=1&name=pilot",
    "#score=1&score=2",
    "#score=02",
    "#score=+2",
    "#score=2.0",
    "#score=2e1",
    "#score=-1",
    "#score=%32",
    "#score= 1",
    "#score=1 ",
    "#score=NaN",
    "#Score=1"
  ])
    assert.equal(readClickTarget(hash), null, hash);
});
