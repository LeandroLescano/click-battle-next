import assert from "node:assert/strict";
import test from "node:test";

import {readActiveReactionRound} from "../../lib/game/compatActiveReactionRound.ts";

const selected = {
  status: "signal",
  roundId: "old",
  signalAt: 1_850,
  windowMs: 900,
  signalDelayMs: 500,
  syncBufferMs: 150
};
const roomWith = (round: unknown) => ({
  reactionCurrentRoundId: "current",
  reactionRounds: {current: round, old: {...selected, status: "ended"}}
});

test("the current path and frozen reaction window win over stale data", () => {
  const room = roomWith(selected);
  assert.deepEqual(readActiveReactionRound(room, 2_500), {
    ...selected,
    roundId: "current"
  });
  assert.equal(selected.roundId, "old");
  const old = readActiveReactionRound(
    roomWith({
      status: "scheduled",
      signalAt: 500,
      signalDelayMs: -1
    }),
    2_500
  );
  assert.equal(old?.windowMs, 2_500);
  assert.equal(old?.signalDelayMs, 0);
  assert.equal(old?.syncBufferMs, 0);
});
test("an unselected, invalid or inherited round cannot start the clock", () => {
  for (const patch of [
    {status: "loading"},
    {signalAt: Infinity},
    {signalAt: 0},
    {signalAt: "100"},
    {windowMs: -1},
    {windowMs: "1200"},
    {windowMs: 99},
    {windowMs: 30_001},
    {windowMs: 250.7}
  ])
    assert.equal(
      readActiveReactionRound(roomWith({...selected, ...patch})),
      null
    );
  for (const malformed of [
    null,
    {},
    roomWith(null),
    {
      reactionCurrentRoundId: "current",
      reactionRounds: Object.create({current: selected})
    }
  ])
    assert.equal(readActiveReactionRound(malformed), null);
  for (const windowMs of [100, 30_000]) {
    assert.equal(
      readActiveReactionRound(roomWith({...selected, windowMs}))?.windowMs,
      windowMs
    );
  }
});
