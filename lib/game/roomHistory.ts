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

// Older documents may lack either the configured limit or the attendance peak.
export function recordedCount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
}

export function readRoomDate(value: unknown): Date | undefined {
  let date = value;
  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  )
    date = value.toDate();
  else if (typeof value === "string" || typeof value === "number")
    date = new Date(value);
  return date instanceof Date && Number.isFinite(date.getTime())
    ? date
    : undefined;
}

export function recordedExit(created: Date, raw: unknown) {
  const exit = readRoomDate(raw);
  return exit && exit >= created ? exit : undefined;
}
