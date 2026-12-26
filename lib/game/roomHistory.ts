import type {GamePlayed} from "../../interfaces/RoomStats.ts";

// The browser may re-submit a completed round on the next checkpoint or on
// exit. Keep the original payload, including any server-added metadata.
export function getUnsavedRounds(
  saved: readonly GamePlayed[],
  pending: readonly GamePlayed[]
) {
  const seen = new Set(saved.map((game) => game.roundId).filter(Boolean));
  return pending.filter(({roundId}) => {
    if (!roundId) return true; // Earlier records did not have an id.
    if (seen.has(roundId)) return false;
    seen.add(roundId);
    return true;
  });
}
