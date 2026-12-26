"use client";
import {AdCard} from "components-new/CardGameAd";
import {AD_PLACEMENTS} from "lib/ads/placements";

export const RankingAd = () => (
  <AdCard
    desktop={AD_PLACEMENTS.rankingBottomDesktop}
    desktopMinWidth={1536}
    className="relative flex min-h-[132px] w-64 shrink-0 items-center justify-center overflow-hidden border-primary-300/70 bg-primary-100 p-0 pt-5"
  />
);
