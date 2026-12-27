import {getFirestore} from "firebase-admin/firestore";
import type {Metadata} from "next";
import {unstable_cache} from "next/cache";
import {connection} from "next/server";
import React from "react";

import {AdsenseScript} from "components-new/CardGameAd/AdsenseScript";
import {Ranking} from "components-new/Ranking";
import {customInitApp} from "lib/firebase-admin-config";
import {loadClassicRanking} from "lib/ranking/loadClassic";
import {buildPublicReactionRanking} from "lib/ranking/publicRanking";
import {getRankingRooms} from "lib/ranking/queries";
import {availableRankings, boundedRankingRead} from "lib/ranking/recovery";
import {createRouteMetadata} from "lib/seo/metadata";

export async function generateMetadata(): Promise<Metadata> {
  return createRouteMetadata("ranking");
}

const readRooms = boundedRankingRead(() => {
  customInitApp();
  return getRankingRooms(getFirestore());
});

const loadReactionRanking = unstable_cache(
  async () => ({
    entries: buildPublicReactionRanking(await readRooms()),
    lastUpdate: new Date()
  }),
  ["public-reaction-ranking-v3"],
  {revalidate: 3600}
);

const RankingWrapper = async () => {
  // Wait for the request before starting either read. Never seed the public
  // cache from a build environment or settle a Next prerender bailout.
  await connection();
  const rankings = await availableRankings(
    loadClassicRanking(),
    loadReactionRanking()
  );
  const complete = Boolean(rankings["classic-speed"] && rankings.reaction);
  if (!complete) {
    console.warn("Public ranking temporarily unavailable", {
      classic: !rankings["classic-speed"],
      reaction: !rankings.reaction
    });
  }
  return (
    <>
      {complete && <AdsenseScript />}
      <Ranking rankings={rankings} />
    </>
  );
};

export default RankingWrapper;
