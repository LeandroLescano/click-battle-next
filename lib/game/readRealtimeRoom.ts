import {
  parseGameSnapshot,
  type RoomUser
} from "@leandrolescano/click-battle-core";

// Compatibility with core 1.3.0. RTDB record ids override stale embedded keys.
// Pass the current kick marker to the game, but do not count removed users as seats.
function prepareRealtimeRoom(raw: unknown, uid?: string) {
  if (
    !raw ||
    typeof raw !== "object" ||
    !("settings" in raw) ||
    !raw.settings ||
    typeof raw.settings !== "object" ||
    !("ownerUser" in raw) ||
    !raw.ownerUser ||
    typeof raw.ownerUser !== "object" ||
    !("username" in raw.ownerUser) ||
    typeof raw.ownerUser.username !== "string" ||
    ("password" in raw.settings &&
      raw.settings.password != null &&
      typeof raw.settings.password !== "string") ||
    ("cleanupTombstone" in raw && raw.cleanupTombstone)
  )
    return null;
  const users = "listUsers" in raw ? raw.listUsers : null;
  const listUsers: Record<string, {key: string; kickOut?: unknown}> =
    Object.create(null);
  if (users && typeof users === "object") {
    for (const [id, player] of Object.entries(users)) {
      if (
        !player ||
        typeof player !== "object" ||
        typeof player.username !== "string" ||
        !player.username.trim()
      )
        continue;
      const key = Array.isArray(users) ? player.key : id;
      if (typeof key !== "string" || !key) continue;
      listUsers[key] = {...player, key};
    }
  }
  return {
    ...raw,
    listUsers: Object.values(listUsers).filter(
      (player) => !player.kickOut || player.key === uid
    )
  };
}

function entryTime(player: RoomUser): [number, number] {
  const stamp = player.enterDate;
  if (stamp && Number.isSafeInteger(stamp.seconds) && stamp.seconds >= 0) {
    const nanos = stamp.nanoseconds;
    return [
      stamp.seconds,
      Number.isInteger(nanos) && nanos >= 0 && nanos < 1e9 ? nanos : 0
    ];
  }
  const ms = typeof stamp?.toMillis === "function" ? stamp.toMillis() : NaN;
  if (!Number.isFinite(ms) || ms < 0) return [0, 0];
  return [Math.floor(ms / 1000), (ms % 1000) * 1e6];
}

// Only resolve simultaneous admissions when there are more active players
// than seats. Do not reorder the list displayed by either client.
function exceedsCapacity(
  active: readonly RoomUser[],
  limit: number,
  owner: string | undefined,
  localUID?: string
): boolean {
  if (!localUID || localUID === owner || active.length < limit) return false;
  const local = active.find((user) => user.key === localUID);
  if (!local) return true;
  if (active.length === limit) return false;
  const [seconds, nanos] = entryTime(local);
  let earlier = 0;
  for (const player of active) {
    const [s, n] = entryTime(player);
    if (
      (owner && player.key === owner) ||
      s < seconds ||
      (s === seconds &&
        (n < nanos || (n === nanos && (player.key ?? "") < localUID)))
    ) {
      earlier++;
    }
  }
  return earlier >= limit;
}

// The registry version of parseGameSnapshot resolves just one overflow
// and only compares whole seconds. Remove this adapter with the next core.
export function readRealtimeRoom(
  raw: unknown,
  key: string | null,
  uid?: string
) {
  const record = prepareRealtimeRoom(raw, uid);
  if (!record) return null;
  const parsed = parseGameSnapshot(record, key, uid);
  if (!parsed) return null;
  const {game, listUsers, kickedOut} = parsed;
  // The installed 1.3 parser only checks that normalized values are positive.
  if (
    !Number.isSafeInteger(game.settings.timer) ||
    !Number.isSafeInteger(game.settings.maxUsers) ||
    !Object.values(game.modeSettings.config).every(Number.isSafeInteger)
  )
    return null;
  return {
    ...parsed,
    isRoomFull:
      !kickedOut &&
      exceedsCapacity(
        listUsers,
        game.settings.maxUsers,
        game.ownerUser.key,
        uid
      )
  };
}
