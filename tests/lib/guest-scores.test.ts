import {Timestamp} from "firebase/firestore";
import assert from "node:assert/strict";
import test from "node:test";

import {
  compareClassicScores,
  mergeMaxScores
} from "../../lib/game/compatMaxScores.ts";

const score = (time: number, clicks: number) => ({
  time,
  clicks,
  date: Timestamp.now()
});
test("saving a guest to an existing account includes a new duration", () => {
  const five = score(5, 4);
  const ten = score(10, 1);
  assert.deepEqual(mergeMaxScores([five], [ten]), [five, ten]);
  assert.deepEqual(mergeMaxScores([], [ten]), [ten]);
  assert.deepEqual(mergeMaxScores(undefined, [ten]), [ten]);
});
test("a worse or equal result retains the original score including its Firestore timestamp", () => {
  const best = score(5, 15);
  const merged = mergeMaxScores([best], [score(5, 10), score(5, 15)]);
  assert.equal(merged[0].date, best.date);
  assert.deepEqual(mergeMaxScores(merged, [best]), [best]);
});
test("bad historical records cannot poison a valid duration in the ranking", () => {
  const best = score(5, 15);
  assert.deepEqual(mergeMaxScores([score(0, 12), score(5, Infinity), best]), [
    best
  ]);
});

test("Classic ties are ordered identically on web and mobile even for repeated names", () => {
  const rows = [
    {key: "a", username: "Kim", clicks: 1},
    {key: "Z", username: "Kim", clicks: 1},
    {key: "1", username: "Kim"},
    {key: "2", username: "Kim", clicks: 2},
    {username: "Old", clicks: 1}
  ];
  for (const snapshot of [rows, [...rows].reverse()]) {
    assert.deepEqual(
      [...snapshot].sort(compareClassicScores).map((row) => row.key),
      ["2", "Z", "a", undefined, "1"]
    );
  }
});
