import type {PublicRankingEntry} from "./publicRanking.ts";

// Only for the two shared, public reads. The SDK may still finish after the
// deadline. Only the winning promise can populate the Next data cache.
export function boundedRankingRead<T>(query: () => Promise<T>, waitMs = 4000) {
  let pending: Promise<T> | undefined;
  return () => {
    if (pending) return pending;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error("Ranking read timed out")),
        waitMs
      );
    });
    pending = Promise.race([Promise.resolve().then(query), deadline]).finally(
      () => {
        clearTimeout(timer);
        pending = undefined;
      }
    );
    return pending;
  };
}

type Standings = {entries: PublicRankingEntry[]; lastUpdate: Date};

// Handle failures outside unstable_cache so retry can actually fetch fresh data.
export async function availableRankings(
  classicRead: Promise<{users: PublicRankingEntry[]; lastUpdate: Date}>,
  reactionRead: Promise<Standings>
) {
  const [classic, reaction] = await Promise.allSettled([
    classicRead,
    reactionRead
  ]);
  return {
    "classic-speed":
      classic.status === "fulfilled"
        ? {
            entries: classic.value.users,
            lastUpdate: classic.value.lastUpdate
          }
        : null,
    reaction:
      reaction.status === "fulfilled"
        ? {
            entries: reaction.value.entries,
            lastUpdate: reaction.value.lastUpdate
          }
        : null
  };
}
