import type {GameUser} from "@leandrolescano/click-battle-core";
import type {Firestore} from "firebase-admin/firestore";

import {mergeMaxScores} from "../game/compatMaxScores.ts";

import type {ReactionRankingRoom} from "./publicRanking.ts";

type RankingSource = Pick<Firestore, "collection">;

export async function getRankingUsers(
  source: RankingSource
): Promise<GameUser[]> {
  const snapshot = await source
    .collection("users")
    .where("maxScores", "!=", [])
    .select("username", "maxScores")
    .get();
  // The inequality orders by the array. Restore Firestore's previous document
  // id order before the stable CPS sort, so ties keep their original order.
  return snapshot.docs
    .sort((a, b) => Buffer.compare(Buffer.from(a.id), Buffer.from(b.id)))
    .flatMap((doc) => {
      const {username, maxScores} = doc.data();
      if (
        typeof username !== "string" ||
        !username.trim() ||
        !Array.isArray(maxScores)
      )
        return [];
      return [{username, maxScores: mergeMaxScores(maxScores)}];
    });
}

export async function getRankingRooms(
  source: RankingSource
): Promise<ReactionRankingRoom[]> {
  const snapshot = await source
    .collection("rooms")
    .where("gamesPlayed", "!=", [])
    .select("gamesPlayed")
    .get();
  return snapshot.docs.flatMap((doc) => {
    const {gamesPlayed} = doc.data();
    return Array.isArray(gamesPlayed) ? [{gamesPlayed}] : [];
  });
}
