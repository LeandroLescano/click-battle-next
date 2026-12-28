import assert from "node:assert/strict";
import test from "node:test";

import {
  formatDateInput,
  formatRoomDate,
  getRoomStatsDateRange,
  recentPeriod,
  previousPeriod,
  resolveRoomPeriod,
  periodDates
} from "../../lib/game/adminDateRange.ts";
import {summarizeRooms} from "../../lib/game/adminRoomStats.ts";
import {
  readRoomDate,
  recordedCount,
  recordedExit
} from "../../lib/game/roomHistory.ts";

const now = new Date(2024, 2, 2, 0, 4);
const week = {start: "2024-02-25", end: "2024-03-02"};

test("calendar weeks, leap days and matching windows do not depend on UTC offsets", () => {
  assert.equal(formatDateInput(now), "2024-03-02");
  assert.deepEqual(formatRoomDate(now), {day: "02/03/2024", time: "00:04"});
  assert.deepEqual(recentPeriod(7, now), week);
  assert.deepEqual(previousPeriod(week), {
    start: "2024-02-18",
    end: "2024-02-24"
  });
  assert.deepEqual(previousPeriod(recentPeriod(1, new Date(2025, 0, 1))), {
    start: "2024-12-31",
    end: "2024-12-31"
  });
  assert.equal(previousPeriod(null), null);
  assert.equal(previousPeriod({start: "0001-01-01", end: "0001-01-01"}), null);
  for (const month of [2, 10]) {
    const period = recentPeriod(28, new Date(2026, month, 21, 23, 56));
    const before = previousPeriod(period);
    assert.ok(before);
    assert.equal(periodDates(before).length, 28);
    assert.equal(
      new Set([...periodDates(before), ...periodDates(period)]).size,
      56
    );
    assert.equal(
      getRoomStatsDateRange(before.start, before.end).end!.getTime() + 1,
      getRoomStatsDateRange(period.start, period.end).start!.getTime()
    );
  }
});

test("invalid date bookmarks fall back to a bounded week before querying", () => {
  for (const [start, end] of [
    ["2023-02-29", null],
    ["2024-03-10", "2024-03-09"],
    ["", null],
    [null, "2024-11-31"],
    ["not a day", "2024-03-15"]
  ]) {
    assert.deepEqual(resolveRoomPeriod(start, end, false, now), {
      period: week,
      invalid: true
    });
    assert.throws(() => getRoomStatsDateRange(start, end), RangeError);
  }
  assert.deepEqual(resolveRoomPeriod(null, "2024-01-02", false, now).period, {
    start: "2024-01-02",
    end: "2024-01-02"
  });
  assert.deepEqual(resolveRoomPeriod("2024-04-01", null, false, now).period, {
    start: "2024-04-01",
    end: "2024-04-01"
  });
  assert.equal(resolveRoomPeriod(null, null, true, now).period, null);
  assert.deepEqual(resolveRoomPeriod("2024-03-02", null, true, now).period, {
    start: "2024-03-02",
    end: "2024-03-02"
  });
});

const room = (date: number, counts: number[], seconds?: number) => {
  const created = new Date(2024, 1, date, 14);
  return {
    created,
    removed: new Date(created.getTime() + (seconds ?? 0) * 1000),
    hasRecordedExit: seconds != null,
    gamesPlayed: counts.map((numberOfUsers) => ({
      numberOfUsers,
      maxClicks: 1,
      timer: 10
    }))
  };
};

test("distinct saved, playing and repeating cohorts and unrounded exit times", () => {
  const data = summarizeRooms(
    [room(29, [2, 3, 0], 29), room(26, [2], 31), room(29, [])],
    week
  );
  assert.equal(data.rooms, 3);
  assert.equal(data.games, 4);
  assert.equal(data.playing, 2);
  assert.equal(data.repeating, 1);
  assert.equal(data.playRate, 2 / 3);
  assert.equal(data.repeatRate, 1 / 2);
  assert.equal(data.counted, 3);
  assert.equal(data.playerAverage, 7 / 3);
  assert.equal(data.exits, 2);
  assert.equal(data.avgMinutes, 0.5);
  assert.deepEqual(
    data.daily.map((d) => d.rooms),
    [0, 1, 0, 0, 2, 0, 0]
  );
  assert.equal(data.daily[4].label, "29/2/24");
  assert.equal(data.daily[4].playerAverage, 2.5);
  assert.equal(data.daily[0].playerAverage, null);
});

test("zero room and missing-player samples never display invalid quotients", () => {
  const empty = summarizeRooms([], week);
  assert.equal(empty.playRate, null);
  assert.equal(empty.repeatRate, null);
  assert.equal(empty.avgMinutes, null);
  assert.equal(empty.playerAverage, null);
  const waiting = summarizeRooms([room(27, [])], null);
  assert.equal(waiting.playRate, 0);
  assert.equal(waiting.repeatRate, null);
  const one = summarizeRooms([room(28, [0], -7)], null);
  assert.equal(one.repeatRate, 0);
  assert.equal(one.avgMinutes, null);
  assert.equal(one.daily[0].playerAverage, null);
});

test("wide history is sparse with chronological labels and no duplicate dates", () => {
  const history = summarizeRooms(
    [room(29, [4]), room(25, []), room(25, [2, 4])],
    {start: "0001-01-01", end: "9999-12-31"}
  );
  assert.deepEqual(
    history.daily.map((d) => d.label),
    ["25/2/24", "29/2/24"]
  );
  assert.deepEqual(
    history.daily.map((d) => d.games),
    [2, 1]
  );
});
test("the two-minute rate uses timed arrivals only, including a true zero and excluding old or corrupt rows", () => {
  const data = summarizeRooms(
    [
      room(26, [2]),
      ...[-1, NaN, 0, 1000, 120000, 120001].map((firstRivalMs) => ({
        ...room(26, [2]),
        firstRivalMs
      }))
    ],
    week
  );
  assert.equal(data.rooms, 7);
  assert.equal(data.timed, 4);
  assert.equal(data.matched, 3);
  assert.equal(data.matchedRate, 0.75);
  assert.equal(data.medianMs, 60500);
  assert.equal(summarizeRooms([room(26, [])], week).matchedRate, null);
  assert.equal(
    summarizeRooms([{...room(26, [2]), firstRivalMs: 0}], week).medianMs,
    0
  );
});

test("rooms without a completed round are split by observed attendance only", () => {
  const sample = room(27, []);
  const data = summarizeRooms(
    [
      {...sample, maxUsersConnected: 1, maxUsersConfigured: 8},
      {...sample, maxUsersConnected: 2},
      {...sample, firstRivalMs: 0, maxUsersConnected: 1},
      {...sample, firstRivalMs: 120001},
      {...sample, maxUsersConfigured: 8},
      {...sample, firstRivalMs: -1, maxUsersConnected: 1.5},
      {...sample, firstRivalMs: NaN, maxUsersConnected: 0},
      {...room(28, [2]), maxUsersConnected: 2},
      room(29, [0, 3])
    ],
    week
  );
  assert.deepEqual(data.unfinished, {hostOnly: 1, withOpponent: 3, unknown: 3});
  assert.equal(
    Object.values(data.unfinished).reduce((sum, count) => sum + count, 0),
    data.rooms - data.playing
  );
  assert.equal(data.timed, 2);
  assert.equal(data.matchedRate, 0.5);
  assert.equal(data.repeatRate, 0.5);
});

test("no saved rooms and all rooms played have distinct denominators", () => {
  const empty = summarizeRooms([], null);
  const played = summarizeRooms([room(26, [2])], week);
  assert.deepEqual(empty.unfinished, {
    hostOnly: 0,
    withOpponent: 0,
    unknown: 0
  });
  assert.deepEqual(played.unfinished, empty.unfinished);
  assert.equal(empty.playRate, null);
  assert.equal(played.playRate, 1);
});

test("only reported limits count towards room capacity, never player peaks", () => {
  const sample = {...room(28, []), maxUsersConnected: 3};
  const summary = summarizeRooms(
    [
      sample,
      ...[8, 2, 8, 0, -1, 2.5, NaN, Infinity].map((maxUsersConfigured) => ({
        ...sample,
        maxUsersConfigured
      }))
    ],
    week
  );
  assert.deepEqual(summary.capacities, {2: 1, 8: 2});
  assert.equal(summary.knownLimits, 3);
  assert.equal(summary.unfinished.withOpponent, 9);
  assert.equal(recordedCount(0), null);
  assert.equal(recordedCount(Number.MAX_SAFE_INTEGER + 1), null);
  assert.equal(recordedCount(undefined), null);
  assert.equal(recordedCount(1), 1);
});

test("stored dates must be usable and an exit cannot predate creation", () => {
  const created = new Date("2026-12-21T03:00:00.000Z");
  assert.deepEqual(readRoomDate(created), created);
  assert.deepEqual(readRoomDate({toDate: () => created}), created);
  assert.deepEqual(readRoomDate(created.toISOString()), created);
  assert.deepEqual(readRoomDate(0), new Date(0));
  for (const value of [
    null,
    undefined,
    "bad",
    true,
    NaN,
    [],
    new Date(NaN),
    {toDate: () => "bad"}
  ]) {
    assert.equal(readRoomDate(value), undefined);
    assert.equal(recordedExit(created, value), undefined);
  }
  assert.equal(recordedExit(created, created.getTime() - 1), undefined);
  assert.equal(recordedExit(created, created), created);
  assert.deepEqual(
    recordedExit(created, created.getTime() + 1),
    new Date(created.getTime() + 1)
  );
});
