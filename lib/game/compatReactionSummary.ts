// Mirrors core/src/reactionSummary.ts while the registry is on 1.3.0.
/** A plausible client-measured round can appear in the casual ranking.
 * This validates the summary, not the device clock or the player's skill. */
export interface ReactionRoundSummary {
  roundId?: string;
  gameMode?: string;
  numberOfUsers?: number;
  validReactions?: number;
  falseStarts?: number;
  noReactions?: number;
  reactionWindowMs?: number;
  fastestReactionMs?: number | null;
  winnerMetric?: string;
  winnerUsername?: string;
  winnerScore?: number | null;
}

export function canRankReaction(
  round: ReactionRoundSummary,
  minimumMs = 100
): boolean {
  const {
    roundId,
    gameMode,
    numberOfUsers,
    validReactions,
    falseStarts,
    noReactions,
    reactionWindowMs,
    fastestReactionMs,
    winnerMetric,
    winnerUsername,
    winnerScore
  } = round;
  const count = (n: unknown): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
  return (
    typeof roundId === "string" &&
    roundId.trim().length > 0 &&
    gameMode === "reaction" &&
    winnerMetric === "reactionMs" &&
    typeof winnerUsername === "string" &&
    winnerUsername.trim().length > 0 &&
    count(numberOfUsers) &&
    numberOfUsers >= 2 &&
    count(validReactions) &&
    validReactions > 0 &&
    count(falseStarts) &&
    count(noReactions) &&
    validReactions + falseStarts + noReactions === numberOfUsers &&
    count(minimumMs) &&
    count(reactionWindowMs) &&
    reactionWindowMs > 0 &&
    count(winnerScore) &&
    fastestReactionMs === winnerScore &&
    winnerScore >= minimumMs &&
    winnerScore <= reactionWindowMs
  );
}

/** Total order for equal scores, independent of locale and display name. */
export function compareReactionTimes(
  left: {playerKey: string; reactionMs?: number; clickedAt?: number},
  right: {playerKey: string; reactionMs?: number; clickedAt?: number}
): number {
  const a = left.reactionMs ?? Infinity;
  const b = right.reactionMs ?? Infinity;
  if (a !== b) return a - b;
  const first = left.clickedAt ?? Infinity;
  const second = right.clickedAt ?? Infinity;
  if (first !== second) return first - second;
  return left.playerKey < right.playerKey
    ? -1
    : left.playerKey === right.playerKey
      ? 0
      : 1;
}
