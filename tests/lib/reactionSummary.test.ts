import assert from "node:assert/strict";
import test from "node:test";

import {
  canRankReaction,
  compareReactionTimes
} from "../../lib/game/compatReactionSummary.ts";
import {buildPublicReactionRanking} from "../../lib/ranking/publicRanking.ts";

const summary = {
  gameMode: "reaction" as const,
  roundId: "tied",
  winnerMetric: "reactionMs" as const,
  numberOfUsers: 3,
  validReactions: 1,
  falseStarts: 1,
  noReactions: 1,
  winnerUsername: "Ada",
  fastestReactionMs: 315,
  reactionWindowMs: 1500,
  winnerScore: 315
};
const confirmed = {...summary, eligible: canRankReaction(summary)};

test("only one consistent qualified result per room and round reaches the public ranking", () => {
  const rows = buildPublicReactionRanking([
    {
      gamesPlayed: [
        confirmed,
        confirmed,
        {
          ...confirmed,
          roundId: "retry",
          winnerScore: 295,
          fastestReactionMs: 295
        },
        {...confirmed, roundId: "wrong", fastestReactionMs: 140},
        {...confirmed, roundId: "empty", winnerUsername: ""},
        {
          ...confirmed,
          roundId: "single",
          numberOfUsers: 1,
          validReactions: 1,
          noReactions: 0,
          falseStarts: 0
        },
        {...confirmed, roundId: "incomplete", winnerScore: 10},
        {...confirmed, roundId: "no", eligible: false},
        {...confirmed, roundId: "inconsistent", validReactions: 0},
        {...summary, roundId: "old"}
      ]
    }
  ]);
  assert.deepEqual(rows, [
    {
      username: "Ada",
      key: "Ada-reaction",
      mode: "reaction",
      roundsWon: 2,
      reactionMs: 295
    }
  ]);
  assert.equal(
    buildPublicReactionRanking([
      {gamesPlayed: [confirmed]},
      {gamesPlayed: [confirmed]}
    ])[0].roundsWon,
    2
  );
});

test("same-name Reaction ties do not depend on browser language or the list order", () => {
  const players = [
    {username: "Javi", playerKey: "b", reactionMs: 300, clickedAt: 4},
    {username: "Javi", playerKey: "Z", reactionMs: 300, clickedAt: 4},
    {username: "Javi", playerKey: "a", reactionMs: 300, clickedAt: 5}
  ];
  assert.equal([...players].sort(compareReactionTimes)[0].playerKey, "Z");
  assert.equal(
    [...players].reverse().sort(compareReactionTimes)[0].playerKey,
    "Z"
  );
});
