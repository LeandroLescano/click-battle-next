import assert from "node:assert/strict";
import test from "node:test";

import {getUnsavedRounds} from "../../lib/game/roomHistory.ts";

const game = {maxClicks: 10, numberOfUsers: 2, timer: 10};
const first = {...game, roundId: "classic:1"};
const second = {...game, roundId: "classic:2"};

test("checkpoints and explicit exit append a Classic round once", () => {
  assert.deepEqual(getUnsavedRounds([], [first, first]), [first]);
  const saved = [{...first, finishedAt: new Date(40)}];
  assert.deepEqual(
    getUnsavedRounds(saved, [{...first, finishedAt: new Date(41)}, second]),
    [second]
  );
  assert.deepEqual(getUnsavedRounds([first, second], [first, second]), []);
  assert.equal(saved[0]?.finishedAt.getTime(), 40);
});

test("retains legacy entries and accepts equally scored rematches", () => {
  const reaction = {...game, roundId: "reaction:1"};
  assert.deepEqual(getUnsavedRounds([game], [first, second, reaction]), [
    first,
    second,
    reaction
  ]);
  assert.deepEqual(getUnsavedRounds([first], [game]), [game]);
});
