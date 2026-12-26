import {getFirestore} from "firebase-admin/firestore";
import type {Metadata} from "next";
import {unstable_cache} from "next/cache";
import React from "react";

import {AdsenseScript} from "components-new/CardGameAd/AdsenseScript";
import {Ranking} from "components-new/Ranking";
import {customInitApp} from "lib/firebase-admin-config";
import {loadClassicRanking} from "lib/ranking/loadClassic";
import {buildPublicReactionRanking} from "lib/ranking/publicRanking";
import {getRankingRooms} from "lib/ranking/queries";
import {createRouteMetadata} from "lib/seo/metadata";

customInitApp();

export async function generateMetadata(): Promise<Metadata> {
  return createRouteMetadata("ranking");
}

const loadReactionRanking = unstable_cache(
  async () => ({
    entries: buildPublicReactionRanking(await getRankingRooms(getFirestore())),
    lastUpdate: new Date()
  }),
  ["public-reaction-ranking-v2"],
  {revalidate: 3600}
);

const RankingWrapper = async () => {
  const [{users, lastUpdate}, reaction] = await Promise.all([
    loadClassicRanking(),
    loadReactionRanking()
  ]);
  const rankings = {"classic-speed": users, reaction: reaction.entries};

  return (
    <>
      <AdsenseScript />
      <Ranking
        rankings={rankings}
        lastUpdate={lastUpdate}
        reactionUpdatedAt={reaction.lastUpdate}
      />
    </>
  );
};

export default RankingWrapper;
