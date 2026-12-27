import {calculateRanking} from "@leandrolescano/click-battle-core";
import {getFirestore} from "firebase-admin/firestore";
import {unstable_cache} from "next/cache";

import {customInitApp} from "lib/firebase-admin-config";

import {toPublicClassicRankingEntry} from "./publicRanking";
import {getRankingUsers} from "./queries";
import {boundedRankingRead} from "./recovery";

const readPlayers = boundedRankingRead(() => {
  customInitApp();
  return getRankingUsers(getFirestore());
});

export const loadClassicRanking = unstable_cache(
  async () => {
    const players = await readPlayers();
    const users = calculateRanking(players).map(toPublicClassicRankingEntry);
    return {users, lastUpdate: new Date()};
  },
  ["public-classic-ranking-v3"],
  {revalidate: 3600}
);
