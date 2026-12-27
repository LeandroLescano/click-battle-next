"use client";

import {useRouter, useSearchParams} from "next/navigation";
import React, {useTransition} from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {ButtonLink} from "components-new/Button/ButtonLink";
import {GameModeTabs} from "components-new/GameModeTabs";
import {LanguageDropdown} from "components-new/LanguageDropdown";
import {LeftArrow} from "icons/LeftArrow";

import {RankingAd} from "./components/RankingAd";
import {RankingList} from "./components/RankingList";
import {RankingMode, RankingProps} from "./types";
import {UpdatedAt} from "./UpdatedAt";

export const Ranking = ({rankings}: RankingProps) => {
  const {t} = useTranslation();
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const selectedMode: RankingMode =
    useSearchParams().get("mode") === "reaction" ? "reaction" : "classic-speed";
  const setSelectedMode = (mode: RankingMode) => {
    if (mode === selectedMode) return;
    // Keep reloads, shared links and retries on this tab without a server
    // navigation or adding a history entry on every arrow key.
    const url = new URL(window.location.href);
    if (mode === "reaction") url.searchParams.set("mode", mode);
    else url.searchParams.delete("mode");
    window.history.replaceState(null, "", url);
  };

  const active = rankings[selectedMode];

  return (
    <main className="min-h-dvh px-5 py-6 md:px-8 md:py-8">
      <section className="relative mx-auto flex h-[calc(100dvh-3rem)] min-h-[34rem] w-full max-w-[96rem] flex-col gap-5 md:h-[calc(100dvh-4rem)] md:min-h-[44rem]">
        <div className="flex items-center justify-between gap-4">
          <ButtonLink
            href="/"
            variant="outlined"
            className="inline-flex min-h-11 items-center gap-1 px-2.5 py-0.5 text-lg md:gap-2 md:px-5 md:py-1 md:text-2xl"
          >
            <LeftArrow />
            {t("Go Back!")}
          </ButtonLink>
          <LanguageDropdown />
        </div>

        <div className="mx-auto flex w-full max-w-[58rem] flex-col items-center gap-2 text-center">
          <h1 className="text-5xl font-bold text-primary-400 dark:text-primary-200 md:text-7xl">
            {selectedMode === "reaction"
              ? t("Fastest reactions")
              : t("Click masters")}
          </h1>
          {active && (
            <p className="text-lg font-semibold text-primary-600 dark:text-primary-100 md:text-3xl">
              {t("Last update")}: <UpdatedAt date={active.lastUpdate} />
            </p>
          )}
          <p className="max-w-[42rem] text-lg font-semibold text-primary-600 dark:text-primary-100 md:text-xl">
            {selectedMode === "reaction"
              ? t(
                  "Reaction times are measured on each player's device. Results are for fun."
                )
              : t("See who leads Classic Speed and Reaction Battle right now.")}
          </p>
        </div>

        <div className="mx-auto w-full max-w-[58rem]">
          <GameModeTabs
            onSelect={setSelectedMode}
            selectedGameMode={selectedMode}
          />
        </div>

        <section
          id="ranking-results"
          role="tabpanel"
          aria-busy={refreshing}
          aria-labelledby={`ranking-tab-${selectedMode}`}
          tabIndex={0}
          className="relative flex min-h-0 flex-1 items-stretch justify-center overflow-hidden"
        >
          {active ? (
            <div className="mx-auto flex min-h-0 w-full max-w-[58rem] flex-1 flex-col overflow-hidden">
              <RankingList mode={selectedMode} users={active.entries} />
            </div>
          ) : (
            <div className="flex max-w-full flex-col items-center gap-4 overflow-y-auto px-2 py-3 text-center text-xl font-semibold text-primary-700 dark:text-primary-100">
              <p role="status">{t("We couldn’t load this ranking.")}</p>
              <Button
                className="px-5 py-3"
                loading={refreshing}
                onClick={() => startTransition(() => router.refresh())}
              >
                {t("Try again")}
              </Button>
            </div>
          )}
        </section>

        {rankings["classic-speed"] && rankings.reaction && (
          <div className="pointer-events-none absolute bottom-0 right-0 hidden 2xl:block">
            <div className="pointer-events-auto">
              <RankingAd />
            </div>
          </div>
        )}
      </section>
    </main>
  );
};
