// Compatibility with the published core 1.3. Replace this module with the
// roomLifecycle exports when the updated package ships.
export const HOST_DISCONNECT_GRACE_MS = 30_000;
export const HOST_LEASE_EXPIRY_MS = 90_000;
export const LEGACY_ROOM_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type RoomLifecycleState = "active" | "pending" | "stale" | "unknown";
export type RoomLifecycleReason =
  | "cleanup-pending"
  | "lease-active"
  | "disconnect-grace"
  | "host-disconnected"
  | "lease-expired"
  | "legacy-age"
  | "insufficient-evidence";

export type RoomLifecycleAssessment = {
  cleanupAt: number | null;
  expectedSessionId: string | null;
  mayDelete: boolean;
  observedDisconnectedAt: number | null;
  reason: RoomLifecycleReason;
  state: RoomLifecycleState;
};

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function timestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function leaseOf(value: unknown) {
  if (
    !record(value) ||
    typeof value.ownerId !== "string" ||
    !value.ownerId.trim() ||
    typeof value.sessionId !== "string" ||
    !value.sessionId.trim() ||
    !timestamp(value.claimedAt) ||
    !timestamp(value.lastRenewedAt)
  )
    return null;
  return {sessionId: value.sessionId, renewedAt: value.lastRenewedAt};
}

function closing(marker: unknown) {
  return record(marker) && marker.version === 1 && timestamp(marker.closedAt);
}

/** Only this session's signal belongs to the current lifetime of a room. */
export function currentHostSessionId(room: unknown): string | null {
  if (!record(room) || closing(room.cleanupTombstone)) return null;
  return leaseOf(room.hostLease)?.sessionId ?? null;
}

/**
 * Pass server-adjusted time and only the signal for currentHostSessionId.
 * A stale observation is a candidate for a fresh transactional check.
 */
export function assessRoomLifecycle(
  room: unknown,
  now: number
): RoomLifecycleAssessment {
  const unknown: RoomLifecycleAssessment = {
    cleanupAt: null,
    expectedSessionId: null,
    mayDelete: false,
    observedDisconnectedAt: null,
    reason: "insufficient-evidence",
    state: "unknown"
  };
  if (!record(room)) return unknown;
  if (closing(room.cleanupTombstone)) {
    return {
      ...unknown,
      mayDelete: true,
      state: "stale",
      reason: "cleanup-pending"
    };
  }
  if (!timestamp(now)) return unknown;

  const lease = leaseOf(room.hostLease);
  const signal = room.hostDisconnectSignal;
  // A renewal supersedes earlier signals. An old inline signal only
  // applies to legacy rooms, never to a new session in the same room.
  let disconnectedAt: unknown = null;
  if (lease) {
    if (
      record(signal) &&
      timestamp(signal.disconnectedAt) &&
      signal.disconnectedAt >= lease.renewedAt
    ) {
      disconnectedAt = signal.disconnectedAt;
    }
  } else if (room.hostLease == null) {
    disconnectedAt = room.hostDisconnectedAt;
  }

  if (timestamp(disconnectedAt)) {
    const end = disconnectedAt + HOST_DISCONNECT_GRACE_MS;
    const stale = now >= end;
    return {
      cleanupAt: stale ? null : end,
      expectedSessionId: lease?.sessionId ?? null,
      mayDelete: stale,
      observedDisconnectedAt: disconnectedAt,
      reason: stale ? "host-disconnected" : "disconnect-grace",
      state: stale ? "stale" : "pending"
    };
  }
  if (lease) {
    const end = lease.renewedAt + HOST_LEASE_EXPIRY_MS;
    const stale = now >= end;
    return {
      cleanupAt: stale ? null : end,
      expectedSessionId: lease.sessionId,
      mayDelete: stale,
      observedDisconnectedAt: null,
      reason: stale ? "lease-expired" : "lease-active",
      state: stale ? "stale" : "active"
    };
  }
  // An incomplete lease or malformed disconnect isn't an old-style room.
  if (
    room.hostLease != null ||
    room.hostDisconnectedAt != null ||
    !timestamp(room.created)
  )
    return unknown;
  const end = room.created + LEGACY_ROOM_MAX_AGE_MS;
  if (now < end) return {...unknown, cleanupAt: end};
  return {...unknown, mayDelete: true, state: "stale", reason: "legacy-age"};
}
