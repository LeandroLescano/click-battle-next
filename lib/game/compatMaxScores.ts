import type {GameUser, MaxScore} from "@leandrolescano/click-battle-core";

// The registry version (1.3.0) lacks this export. Keep this compatibility
// copy of core/src/ranking.ts until both consumers can use the next release.
/** Keep one best per duration in encounter order. An equal score keeps
 * the original record and its timestamp, including on a retried import. */
export function mergeMaxScores(
  account: readonly MaxScore[] = [],
  incoming: readonly MaxScore[] = []
): MaxScore[] {
  const best = new Map<number, MaxScore>();
  for (const scores of [account, incoming]) {
    if (!Array.isArray(scores)) continue;
    for (const score of scores) {
      if (
        !score ||
        !Number.isSafeInteger(score.clicks) ||
        score.clicks < 0 ||
        !Number.isFinite(score.time) ||
        score.time <= 0 ||
        !Number.isFinite((score.clicks / score.time) * 100)
      ) {
        continue;
      }
      const current = best.get(score.time);
      if (!current || score.clicks > current.clicks)
        best.set(score.time, score);
    }
  }
  return [...best.values()];
}

/** The two Firebase SDKs can enumerate identical scores in different orders.
 * Compare IDs by code unit, independent of device locale or display name.
 * Within a tie, preserve the old order for rows without an ID, after keyed rows. */
export function compareClassicScores(
  left: Pick<GameUser, "key" | "clicks">,
  right: Pick<GameUser, "key" | "clicks">
): number {
  const difference = (right.clicks ?? 0) - (left.clicks ?? 0);
  if (difference) return difference;
  if (!left.key) return right.key ? 1 : 0;
  if (!right.key) return -1;
  return left.key < right.key ? -1 : left.key === right.key ? 0 : 1;
}
