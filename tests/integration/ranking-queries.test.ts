import {initializeApp, deleteApp} from "firebase-admin/app";
import {getFirestore} from "firebase-admin/firestore";
import assert from "node:assert/strict";
import test from "node:test";

import {getRankingRooms, getRankingUsers} from "../../lib/ranking/queries.ts";

test("Firestore ranking reads exclude empty lists and keep the previous tie order", async () => {
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
  const app = initializeApp(
    {projectId: "demo-click-battle-rules"},
    "ranking-queries"
  );
  const db = getFirestore(app);
  const source = db.collection("ranking-tests").doc();
  const users = source.collection("users");
  const rooms = source.collection("rooms");
  const scores = (clicks: number, time: number) => [{clicks, time}];
  const game = {gameMode: "reaction", winnerScore: 230, eligible: true};
  try {
    await Promise.all([
      users
        .doc("z")
        .set({username: "Last", maxScores: scores(10, 2), privateField: true}),
      users.doc("a").set({
        username: "First",
        maxScores: scores(50, 10),
        privateField: true
      }),
      users.doc("empty").set({username: "Empty", maxScores: []}),
      users.doc("none").set({username: "None"}),
      users.doc("invalid").set({username: "Invalid", maxScores: null}),
      rooms.doc("empty").set({gamesPlayed: []}),
      rooms.doc("none").set({privateField: true}),
      rooms.doc("played").set({gamesPlayed: [game], privateField: true})
    ]);
    assert.deepEqual(await getRankingUsers(source), [
      {key: "a", username: "First", maxScores: scores(50, 10)},
      {key: "z", username: "Last", maxScores: scores(10, 2)}
    ]);
    assert.deepEqual(await getRankingRooms(source), [{gamesPlayed: [game]}]);
  } finally {
    await db.recursiveDelete(source);
    await deleteApp(app);
  }
});
