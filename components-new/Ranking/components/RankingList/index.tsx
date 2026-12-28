"use client";

import classNames from "clsx";
import React, {useMemo, useState} from "react";
import {useTranslation} from "react-i18next";

import {Card} from "components-new/Card";
import {LoginModal} from "components-new/LoginModal";
import type {RankingMode} from "components-new/Ranking/types";
import {useAuth} from "contexts/AuthContext";
import {
  toPublicClassicRankingEntry,
  type PublicRankingEntry,
  type PublicReactionRankingEntry
} from "lib/ranking/publicRanking";
import {trackEvent} from "services/analytics";

import {RankingListProps} from "./types";
import "./styles.scss";

const sortEntries = (entries: PublicRankingEntry[], mode: RankingMode) => {
  const items = [...entries];

  if (mode === "reaction") {
    return items.sort((left, right) => {
      const leftReaction = (left as PublicReactionRankingEntry).reactionMs;
      const rightReaction = (right as PublicReactionRankingEntry).reactionMs;

      if (leftReaction !== rightReaction) {
        return leftReaction - rightReaction;
      }

      return (
        (right as PublicReactionRankingEntry).roundsWon -
        (left as PublicReactionRankingEntry).roundsWon
      );
    });
  }

  return items.sort(
    (left, right) =>
      (right as Extract<PublicRankingEntry, {mode: "classic-speed"}>).cps -
      (left as Extract<PublicRankingEntry, {mode: "classic-speed"}>).cps
  );
};

export const RankingList = ({mode, users}: RankingListProps) => {
  const [showModal, setShowModal] = useState(false);
  const {gameUser, loading, user} = useAuth();
  const {t} = useTranslation();
  const {sortedEntries, possiblePos} = useMemo(() => {
    const sorted = sortEntries(users, mode);
    if (mode !== "classic-speed" || !user || !gameUser?.maxScores?.length)
      return {sortedEntries: sorted};
    const scores = gameUser.maxScores.filter(
      (score) => score.time > 0 && Number.isFinite(score.clicks / score.time)
    );
    if (!scores.length) return {sortedEntries: sorted};
    const best = scores.reduce((a, b) =>
      a.clicks / a.time >= b.clicks / b.time ? a : b
    );
    const cps = Math.round((best.clicks / best.time) * 100) / 100;
    if (user.isAnonymous) {
      const index = sorted.findIndex(
        (entry) => entry.mode === "classic-speed" && entry.cps <= cps
      );
      return {
        sortedEntries: sorted,
        possiblePos: index < 0 ? sorted.length + 1 : index + 1
      };
    }
    if (sorted.some((entry) => entry.username === gameUser.username))
      return {sortedEntries: sorted};
    const ownEntry = toPublicClassicRankingEntry(
      {
        username: gameUser.username,
        cps,
        time: best.time
      },
      "local"
    );
    return {sortedEntries: sortEntries([...sorted, ownEntry], mode)};
  }, [gameUser, mode, user, users]);

  const toggleModal = () => {
    setShowModal((prev) => !prev);
    trackEvent("toggle_modal_from_motivation", {
      action: "toggle_modal_from_motivation",
      gameMode: mode,
      possiblePos
    });
  };

  const emptyCopy =
    mode === "reaction"
      ? t(
          "No public Reaction Battle results yet. You can see round results in your room."
        )
      : t("No classic scores yet");

  const promoCopy = t("You want to be here?");

  return (
    <div className="ranking-list mx-auto flex min-h-0 w-full max-w-[58rem] flex-1 flex-col gap-4 overflow-hidden">
      <div
        tabIndex={0}
        role="region"
        aria-label={
          mode === "reaction" ? t("Fastest reactions") : t("Click masters")
        }
        className="click-master-list flex min-h-0 flex-1 flex-col gap-6 overflow-auto pt-1 xl:max-w-[57rem]"
      >
        {sortedEntries.length === 0 ? (
          <Card className="ranking-empty mx-auto flex w-full max-w-4xl items-center justify-center p-8 text-center text-xl font-bold text-primary-500 md:p-12 md:text-3xl">
            {emptyCopy}
          </Card>
        ) : (
          sortedEntries.map((entry, i) => {
            const ownClasses = "!text-primary-700 !bg-primary-200";
            const isCurrentUser = gameUser?.username === entry.username;
            const scoreLabel =
              entry.mode === "reaction"
                ? `${entry.reactionMs} ms`
                : `${entry.cps} cps (${entry.time}s)`;
            const metaLabel =
              entry.mode === "reaction"
                ? `${entry.roundsWon} ${entry.roundsWon === 1 ? t("win") : t("wins")}`
                : null;

            return (
              <div
                key={entry.key}
                className="ranking-row flex w-full max-w-4xl self-center items-center gap-3 md:gap-6"
              >
                <span className="min-w-[2.25ch] shrink-0 whitespace-nowrap text-end text-lg font-extrabold text-primary-600 dark:text-primary-200 md:text-5xl">
                  {i + 1}.
                </span>
                <Card
                  className={classNames(
                    "mb-0 flex min-w-0 flex-1 items-center justify-between gap-2 p-2.5 text-lg font-bold md:gap-4 text-primary-500 md:px-5 md:py-6 md:text-3xl",
                    isCurrentUser && ownClasses
                  )}
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {entry.username || "???????"}
                  </span>
                  <span className="flex max-w-full shrink-0 flex-col items-end text-right leading-none">
                    <span className="text-lowercase">{scoreLabel}</span>
                    {metaLabel && (
                      <span className="mt-1 text-base uppercase md:text-xl">
                        {metaLabel}
                      </span>
                    )}
                  </span>
                </Card>
              </div>
            );
          })
        )}
      </div>
      {mode === "classic-speed" && !loading && (!user || user.isAnonymous) && (
        <Card className="mx-auto w-fit max-w-full px-5 py-4 text-center text-lg [text-wrap:balance] text-primary-600 md:py-6 md:text-3xl">
          {possiblePos ? (
            <div className="flex flex-col items-center gap-2 px-4 text-center md:flex-row md:gap-8 md:text-left">
              <span>
                {t(
                  "Wow! You're at position N on the leaderboard! Want to claim your spot and keep playing?",
                  {position: possiblePos}
                )}
              </span>
              <button
                type="button"
                className="min-h-11 font-bold underline"
                onClick={toggleModal}
              >
                {t("Sign up")}
              </button>
            </div>
          ) : (
            <>
              {promoCopy}{" "}
              <button
                type="button"
                className="min-h-11 font-bold underline"
                onClick={toggleModal}
              >
                {t("Sign up")}
              </button>{" "}
              {t("and play!")}
            </>
          )}
        </Card>
      )}
      <LoginModal
        allowAnonymous={false}
        show={showModal}
        onClose={toggleModal}
      />
    </div>
  );
};
