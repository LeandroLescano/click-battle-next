import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getFirestore,
  getDocsFromServer,
  query,
  orderBy,
  runTransaction,
  where
} from "firebase/firestore";

import {RoomStats, GamePlayed} from "interfaces/RoomStats";
import {getRoomStatsDateRange} from "lib/game/adminDateRange";
import {
  firstRivalMeasurement,
  shouldRecordRoomExit
} from "lib/game/compatRoomExit";
import {DEFAULT_GAME_MODE} from "lib/game/gameModes";
import {getUnsavedRounds} from "lib/game/roomHistory";

const PATH = "rooms";

const getStatsGameMode = (mode: unknown) =>
  mode === "reaction" || mode === "classic-speed" ? mode : DEFAULT_GAME_MODE;

const toStatsDate = (value: unknown, fallback = new Date()) => {
  if (value instanceof Date) {
    return value;
  }

  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    return value.toDate();
  }

  const parsed = value ? new Date(value as string | number) : fallback;

  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
};

const getValidDates = (dates: Array<Date | undefined>) =>
  dates.filter(
    (date): date is Date =>
      date instanceof Date && !Number.isNaN(date.getTime())
  );

const getFirstDate = (dates: Date[]) =>
  dates.length > 0
    ? new Date(Math.min(...dates.map((date) => date.getTime())))
    : undefined;

const getLastDate = (dates: Date[]) =>
  dates.length > 0
    ? new Date(Math.max(...dates.map((date) => date.getTime())))
    : undefined;

const getStatsGamesPlayed = (
  gamesPlayed: unknown,
  roomGameMode: RoomStats["gameMode"]
): RoomStats["gamesPlayed"] => {
  if (!Array.isArray(gamesPlayed)) {
    return [];
  }

  return gamesPlayed
    .filter((game): game is Partial<RoomStats["gamesPlayed"][number]> =>
      Boolean(game && typeof game === "object")
    )
    .map((game) => ({
      ...game,
      finishedAt: game.finishedAt
        ? toStatsDate(game.finishedAt)
        : game.finishedAt,
      startedAt: game.startedAt ? toStatsDate(game.startedAt) : game.startedAt,
      gameMode: getStatsGameMode(game.gameMode ?? roomGameMode),
      maxClicks: game.maxClicks ?? 0,
      numberOfUsers: game.numberOfUsers ?? 0,
      timer: game.timer ?? 0
    }));
};

// New rooms checkpoint completed rounds, then record an actual host exit
// separately. An interrupted tab is not a measured room close.
const persistRoomStats = async (stats: RoomStats, closing: boolean) => {
  const db = getFirestore();
  const {
    id,
    gamesPlayed,
    created,
    removed,
    closedReason,
    firstRivalMs,
    hasRecordedExit: _exit,
    ...room
  } = stats;
  if (!id) {
    if (closing) await addDoc(collection(db, PATH), stats);
    return;
  }

  const target = doc(db, PATH, id);
  const pending = [...gamesPlayed];
  await runTransaction(db, async (transaction) => {
    const existing = (await transaction.get(target)).data();
    const previous = getStatsGamesPlayed(existing?.gamesPlayed, room.gameMode);
    const additions = getUnsavedRounds(previous, pending);
    if (!closing && !additions.length) return;
    const rounds = [...previous, ...additions];
    const firstGameStartedAt = getFirstDate(
      getValidDates(rounds.map((game) => game.startedAt))
    );
    const lastGameFinishedAt = getLastDate(
      getValidDates(rounds.map((game) => game.finishedAt))
    );
    const start = toStatsDate(existing?.created, created);
    if (closing && !shouldRecordRoomExit(start, removed, rounds.length)) return;

    transaction.set(
      target,
      {
        ...room,
        ...firstRivalMeasurement(existing?.firstRivalMs, firstRivalMs),
        created: start,
        maxUsersConnected: Math.max(
          existing?.maxUsersConnected ?? 0,
          room.maxUsersConnected
        ),
        hadAnyGame: rounds.length > 0,
        roundsPlayed: rounds.length,
        ...(firstGameStartedAt ? {firstGameStartedAt} : {}),
        ...(lastGameFinishedAt ? {lastGameFinishedAt} : {}),
        ...(additions.length ? {gamesPlayed: arrayUnion(...additions)} : {}),
        ...(closing
          ? {
              removed,
              closedReason: closedReason ?? "unknown",
              durationSeconds: Math.max(
                0,
                Math.round((removed.getTime() - start.getTime()) / 1000)
              )
            }
          : {})
      },
      {merge: true}
    );
  });
};

export const addRoomStats = (stats: RoomStats) => persistRoomStats(stats, true);

export const recordCompletedRound = (stats: RoomStats, game: GamePlayed) => {
  stats.gamesPlayed.push(game);
  // Don't block a rematch on Firestore. A later round or exit retries all
  // pending rounds, with the transaction deduplicating by room + round id.
  if (stats.id) void persistRoomStats(stats, false).catch(console.error);
};

export const getRoomStats = async (
  startDate?: string | null,
  endDate?: string | null
): Promise<RoomStats[]> => {
  const roomsCollection = collection(getFirestore(), PATH);
  let q = query(roomsCollection, orderBy("created", "desc"));
  const rooms: RoomStats[] = [];

  const {end, start} = getRoomStatsDateRange(startDate, endDate);

  if (start) {
    q = query(q, where("created", ">=", start));
  }
  if (end) {
    q = query(q, where("created", "<=", end));
  }

  await getDocsFromServer(q).then((snapshot) => {
    if (snapshot.docs.length === 0) return [];

    snapshot.docs.forEach((room) => {
      const roomData = room.data();
      const gameMode = getStatsGameMode(roomData.gameMode);
      const created = toStatsDate(roomData.created);
      const gamesPlayed = getStatsGamesPlayed(roomData.gamesPlayed, gameMode);
      const removed = toStatsDate(roomData.removed, created);
      rooms.push({
        ...roomData,
        created,
        durationSeconds:
          roomData.durationSeconds ??
          Math.max(
            0,
            Math.round((removed.getTime() - created.getTime()) / 1000)
          ),
        firstGameStartedAt: roomData.firstGameStartedAt
          ? toStatsDate(roomData.firstGameStartedAt)
          : undefined,
        gamesPlayed,
        gameMode,
        hasRecordedExit: roomData.removed != null,
        hadAnyGame: gamesPlayed.length > 0,
        lastGameFinishedAt: roomData.lastGameFinishedAt
          ? toStatsDate(roomData.lastGameFinishedAt)
          : undefined,
        maxUsersConfigured:
          roomData.maxUsersConfigured ?? roomData.maxUsersConnected,
        removed,
        roundsPlayed: gamesPlayed.length,
        id: room.id
      } as RoomStats);
    });
  });

  return rooms;
};
