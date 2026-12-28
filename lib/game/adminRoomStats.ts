import type {RoomStats} from "../../interfaces/RoomStats.ts";
import {withinTwoMinutes} from "../analytics/roomWait.ts";

import {
  formatDateInput,
  periodDates,
  type RoomPeriod
} from "./adminDateRange.ts";
import {recordedCount} from "./roomHistory.ts";

type Sample = Pick<
  RoomStats,
  "created" | "removed" | "hasRecordedExit" | "gamesPlayed" | "firstRivalMs"
> &
  Partial<Pick<RoomStats, "maxUsersConnected" | "maxUsersConfigured">>;
const bucket = () => ({
  rooms: 0,
  games: 0,
  playing: 0,
  repeating: 0,
  players: 0,
  counted: 0
});

export function summarizeRooms(rooms: Sample[], period: RoomPeriod | null) {
  const dates = periodDates(period);
  const days = new Map(dates.map((key) => [key, bucket()]));
  const total = bucket();
  const waits: number[] = [];
  const capacities: Record<number, number> = {};
  let knownLimits = 0;
  const unfinished = {hostOnly: 0, withOpponent: 0, unknown: 0};
  let exits = 0;
  let durationMs = 0;
  for (const room of rooms) {
    const {firstRivalMs} = room;
    const limit = recordedCount(room.maxUsersConfigured);
    if (limit !== null) {
      capacities[limit] = (capacities[limit] ?? 0) + 1;
      knownLimits++;
    }
    const timed =
      typeof firstRivalMs === "number" &&
      Number.isSafeInteger(firstRivalMs) &&
      firstRivalMs >= 0;
    if (timed) waits.push(firstRivalMs);
    if (room.gamesPlayed.length === 0) {
      // A timed arrival is evidence even if an older peak is missing.
      const peak = recordedCount(room.maxUsersConnected);
      if (timed || (peak !== null && peak > 1)) unfinished.withOpponent++;
      else if (peak === 1) unfinished.hostOnly++;
      else unfinished.unknown++;
    }
    const key = formatDateInput(room.created);
    const day = days.get(key) ?? bucket();
    days.set(key, day);
    day.rooms++;
    const rounds = room.gamesPlayed.length;
    day.games += rounds;
    if (rounds >= 1) day.playing++;
    if (rounds >= 2) day.repeating++;
    for (const game of room.gamesPlayed) {
      const players = recordedCount(game.numberOfUsers);
      if (players !== null) {
        day.players += players;
        day.counted++;
      }
    }
    const elapsed = room.removed.getTime() - room.created.getTime();
    if (room.hasRecordedExit && elapsed >= 0 && Number.isFinite(elapsed)) {
      durationMs += elapsed;
      exits++;
    }
  }

  const daily = [...days.keys()].sort().map((key) => {
    const day = days.get(key)!;
    for (const field of Object.keys(total) as Array<keyof typeof total>)
      total[field] += day[field];
    const [year, month, date] = key.split("-");
    return {
      ...day,
      label: [Number(date), Number(month), year.slice(-2)].join("/"),
      playerAverage: day.counted ? day.players / day.counted : null
    };
  });
  waits.sort((a, b) => a - b);
  const mid = Math.floor(waits.length / 2);
  const medianMs = waits.length
    ? (waits[mid] + waits[Math.floor((waits.length - 1) / 2)]) / 2
    : null;
  const matched = waits.filter(withinTwoMinutes).length;
  return {
    capacities,
    knownLimits,
    unfinished,
    timed: waits.length,
    matched,
    medianMs,
    matchedRate: waits.length ? matched / waits.length : null,
    ...total,
    daily,
    exits,
    playRate: total.rooms ? total.playing / total.rooms : null,
    repeatRate: total.playing ? total.repeating / total.playing : null,
    playerAverage: total.counted ? total.players / total.counted : null,
    avgMinutes: exits ? durationMs / (60000 * exits) : null
  };
}
