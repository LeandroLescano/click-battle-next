// Mirrors core/src/roomExit.ts until the next core release.
// Match both owner and connection inside the database transaction. The same
// user may have transferred control between a click and its acknowledgement.
export function canCloseHostedRoom(
  current: unknown,
  owner: string,
  session: string | undefined
): boolean {
  if (!owner || !session || !current || typeof current !== "object")
    return false;
  const room = current as {
    ownerUser?: {key?: unknown};
    hostLease?: {ownerId?: unknown; sessionId?: unknown};
  };
  return (
    room.ownerUser?.key === owner &&
    room.hostLease?.ownerId === owner &&
    room.hostLease.sessionId === session
  );
}

export function roomCreatedAt(value: unknown, fallback: Date): Date {
  const ms = value instanceof Date ? value.getTime() : value;
  if (typeof ms !== "number" || !Number.isSafeInteger(ms) || ms <= 0)
    return fallback;
  const created = new Date(ms);
  return Number.isFinite(created.getTime()) ? created : fallback;
}

// Count the whole history, including rounds played before a reconnect.
export function shouldRecordRoomExit(
  created: Date,
  removed: Date,
  rounds: number
) {
  return rounds > 0 || removed.getTime() - created.getTime() > 30_000;
}

// Zero is a real observation. A second client never overwrites a valid wait.
export function firstRivalMeasurement(stored: unknown, observed?: number) {
  for (const value of [stored, observed]) {
    if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
      return {firstRivalMs: value};
  }
  return {};
}
