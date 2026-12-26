import {calculateRanking} from "@leandrolescano/click-battle-core";
import {getFirestore} from "firebase-admin/firestore";
import {unstable_cache} from "next/cache";

import {toPublicClassicRankingEntry} from "./publicRanking";
import {getRankingUsers} from "./queries";

export const loadClassicRanking = unstable_cache(
  async () => {
    const players = await getRankingUsers(getFirestore());
    const users = calculateRanking(players).flatMap(
      ({key, username, cps, time}) =>
        typeof key === "string"
          ? [toPublicClassicRankingEntry({key, username, cps, time})]
          : []
    );
    return {users, lastUpdate: new Date()};
  },
  ["public-classic-ranking"],
  {revalidate: 3600}
);
