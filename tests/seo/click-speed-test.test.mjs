import assert from "node:assert/strict";
import test from "node:test";

import {
  CLICK_SPEED_TEST_DURATION_SECONDS,
  buildClickSpeedTestResult,
  remainingTestMs
} from "../../lib/click-speed-test/session.ts";

test("uses a short fixed click-speed test duration", () => {
  assert.equal(CLICK_SPEED_TEST_DURATION_SECONDS, 5);
});

test("ticks through the entire interval and never displays a negative or extended duration", () => {
  assert.equal(remainingTestMs(6000, 200), 5000);
  assert.equal(remainingTestMs(6000, 1000), 5000);
  assert.equal(remainingTestMs(6000, 5999), 1);
  assert.equal(remainingTestMs(6000, 6000), 0);
  assert.equal(remainingTestMs(6000, 9000), 0);
});

test("builds a score summary from clicks and the fixed duration", () => {
  assert.deepEqual(buildClickSpeedTestResult(47), {
    clicks: 47,
    clicksPerSecond: 9.4,
    durationSeconds: 5
  });
});
