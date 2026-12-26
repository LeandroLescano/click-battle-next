// Mirrors core/src/activeReactionRound.ts until the next core release.
/** Read the active round from a room snapshot. The pointer and the starting
 * window are authoritative even after a settings update or a reconnect. */
export function readActiveReactionRound(room: unknown, defaultWindowMs = 1500) {
  if (!room || typeof room !== "object") return null;
  const {reactionCurrentRoundId: roundId, reactionRounds: rounds} = room as {
    reactionCurrentRoundId?: unknown;
    reactionRounds?: unknown;
  };
  if (
    typeof roundId !== "string" ||
    !roundId ||
    !rounds ||
    typeof rounds !== "object" ||
    !Object.prototype.hasOwnProperty.call(rounds, roundId)
  )
    return null;

  const raw: unknown = (rounds as Record<string, unknown>)[roundId];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const data = raw as Record<string, unknown>;
  const {status, signalAt, windowMs = defaultWindowMs} = data;
  if (
    (status !== "scheduled" && status !== "signal" && status !== "ended") ||
    typeof signalAt !== "number" ||
    !Number.isFinite(signalAt) ||
    signalAt <= 0 ||
    typeof windowMs !== "number" ||
    !Number.isSafeInteger(windowMs) ||
    windowMs < 100 ||
    windowMs > 30_000
  )
    return null;
  const delay = (ms: unknown) =>
    typeof ms === "number" && Number.isFinite(ms) && ms >= 0 ? ms : 0;
  return {
    ...data,
    roundId,
    status,
    signalAt,
    windowMs,
    signalDelayMs: delay(data.signalDelayMs),
    syncBufferMs: delay(data.syncBufferMs)
  } as const;
}
