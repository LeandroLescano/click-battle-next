// Mirrors core/src/reactionClock.ts until the next core release.
/**
 * Use server time for the shared window, and the monotonic time of the
 * actionable signal for each player's score. The host allows a bounded
 * interval for in-flight writes. Nobody can play during that interval.
 */
const DELIVERY_GRACE_MS = 350;

export function reactionClock(
  round:
    | {status: string; signalAt?: number | null; windowMs: number}
    | null
    | undefined,
  serverNow: number | null
) {
  if (
    !round ||
    serverNow === null ||
    !Number.isFinite(serverNow) ||
    (round.status !== "scheduled" && round.status !== "signal") ||
    typeof round.signalAt !== "number" ||
    !Number.isFinite(round.signalAt) ||
    round.signalAt <= 0 ||
    !Number.isSafeInteger(round.windowMs) ||
    round.windowMs < 100 ||
    round.windowMs > 30_000
  )
    return {phase: "inactive", nextAt: null} as const;

  const {signalAt, status, windowMs} = round;
  if (serverNow < signalAt) return {phase: "armed", nextAt: signalAt} as const;
  const deadline = signalAt + windowMs;
  if (serverNow < deadline) {
    return {
      phase: status === "signal" ? "open" : "confirming",
      nextAt: deadline
    } as const;
  }
  if (status === "signal" && serverNow < deadline + DELIVERY_GRACE_MS) {
    return {phase: "closing", nextAt: deadline + DELIVERY_GRACE_MS} as const;
  }
  return {phase: "expired", nextAt: null} as const;
}
