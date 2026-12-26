type Ready = {key: string; firstRivalMs?: number};
type Seen = Pick<Storage, "getItem" | "setItem">;
const marker = "clickbattle.lastReadyRoom";

export function createWaitTracker(now: () => number, storage: () => Seen) {
  let pending: {key: string; at: number} | undefined;
  let last: Ready | undefined;

  const restore = (key: string): Ready | undefined => {
    if (last?.key === key) return last;
    try {
      const data: unknown = JSON.parse(storage().getItem(marker) ?? "null");
      if (
        !data ||
        typeof data !== "object" ||
        !("key" in data) ||
        data.key !== key
      )
        return;
      const ms = "firstRivalMs" in data ? data.firstRivalMs : undefined;
      return typeof ms === "number" && Number.isSafeInteger(ms) && ms >= 0
        ? {key, firstRivalMs: ms}
        : {key};
    } catch {
      return;
    }
  };
  return {
    created(key: string) {
      pending = {key, at: now()};
    },
    ready(key: string) {
      const existing = restore(key);
      if (existing) return {send: false, firstRivalMs: existing.firstRivalMs};

      // A reload loses the original monotonic clock. Never time just the
      // tail of an interrupted wait or treat a restored game as an instant join.
      const elapsed = pending?.key === key ? now() - pending.at : null;
      if (pending?.key === key) pending = undefined;
      const firstRivalMs =
        elapsed != null &&
        elapsed >= 0 &&
        Number.isSafeInteger(Math.round(elapsed))
          ? Math.round(elapsed)
          : undefined;
      last = {key, firstRivalMs};
      try {
        storage().setItem(marker, JSON.stringify(last));
      } catch {
        // In-memory deduplication remains available with storage disabled.
      }
      return {send: true, firstRivalMs};
    }
  };
}

export const roomWait = createWaitTracker(
  () => performance.now(),
  () => window.sessionStorage
);

export const withinTwoMinutes = (elapsedMs: number) => elapsedMs <= 120000;

export function waitParameters(firstRivalMs?: number) {
  if (firstRivalMs === undefined) return {};
  return {
    wait_seconds: firstRivalMs / 1000,
    within_two_minutes: withinTwoMinutes(firstRivalMs)
  };
}
