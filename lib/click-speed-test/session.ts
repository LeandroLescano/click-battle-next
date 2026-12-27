export const CLICK_SPEED_TEST_DURATION_SECONDS = 5;
export const TEST_DURATION_MS = CLICK_SPEED_TEST_DURATION_SECONDS * 1000;

/** Use the same monotonic clock for the countdown, the display and each tap. */
export function remainingTestMs(deadline: number, now: number) {
  return Math.max(0, Math.min(TEST_DURATION_MS, deadline - now));
}

export function buildClickSpeedTestResult(clicks: number) {
  return {
    clicks,
    clicksPerSecond: Number(
      (clicks / CLICK_SPEED_TEST_DURATION_SECONDS).toFixed(1)
    ),
    durationSeconds: CLICK_SPEED_TEST_DURATION_SECONDS
  };
}
