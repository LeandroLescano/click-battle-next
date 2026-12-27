// Mirrors core/src/roomSettings.ts until a core version after 1.3.0 ships.
import {readActiveReactionRound} from "./compatActiveReactionRound";

/** Reaction stays in lobby at the room level while a signal is pending.
 * A dangling round pointer is not evidence that a round has finished. */
export function canEditRoomSettings(room: {
  status?: string;
  reactionCurrentRoundId?: unknown;
}): boolean {
  if (room.status !== "lobby" && room.status !== "ended") return false;
  return (
    !room.reactionCurrentRoundId ||
    readActiveReactionRound(room)?.status === "ended"
  );
}

/** Lowering the cap must never evict someone to apply an unrelated change.
 * Use the active roster, excluding players already marked as kicked out. */
export function roomCapacityBounds(players: number, configuredMax: number) {
  const min = Number.isSafeInteger(players) ? Math.max(2, players) : 2;
  const limit =
    Number.isSafeInteger(configuredMax) && configuredMax >= 2
      ? configuredMax
      : 10;
  return {min, max: Math.max(min, limit)};
}
