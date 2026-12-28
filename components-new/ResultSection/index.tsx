import {getDatabase, ref, update} from "firebase/database";
import React from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {Button} from "components-new/Button";
import {Card} from "components-new/Card";
import {useGame} from "contexts/GameContext";
import {useClassicStart} from "hooks/useClassicStart";
import {Trophy} from "icons/Trophy";
import {getDuplicatePlayerLabels} from "lib/game/compatPlayerLabels";
import {getSuffixPosition} from "utils/string";

import "./styles.scss";

const ResultSection = () => {
  const db = getDatabase();
  const {t} = useTranslation();
  const {game, isHost, finalResults} = useGame();

  const labels = getDuplicatePlayerLabels(finalResults?.results ?? []);
  const winner = finalResults?.results[0];

  const getResetClicks = () =>
    Object.fromEntries(
      game.listUsers.map(({key}) => [`listUsers/${key}/clicks`, 0])
    );

  const handleBackToLobby = () => {
    void update(ref(db, `games/${game.key}`), {
      ...getResetClicks(),
      startTime: null,
      status: "lobby"
    }).catch(() => {
      void Swal.fire({
        icon: "error",
        title: t("Unable to return to the lobby. Try again.")
      });
    });
  };

  const {canStart, startRound} = useClassicStart();

  return (
    <>
      <div
        id="result-container"
        className="text-center flex flex-col h-full justify-evenly min-h-0 px-4 md:px-0"
      >
        <div className="flex flex-col gap-3 h-full overflow-hidden">
          <p className="truncate shrink-0 text-2xl md:text-4xl">
            {game?.roomName || ""}
          </p>
          <h1
            id="result"
            className="no-select uppercase text-6xl md:text-9xl font-extrabold"
          >
            {t("resultPosition", {position: finalResults?.localPositionSuffix})}
          </h1>
          <h2 className="text-2xl md:text-6xl flex gap-1.5 md:gap-3 justify-center items-center">
            <Trophy />
            <b className="min-w-0 truncate text-primary-400 dark:text-primary-100">
              {labels.get(winner?.key ?? "") ?? winner?.username}{" "}
            </b>
            {winner?.clicks === 1
              ? t("with 1 click!")
              : t("with n clicks!", {
                  clicks: winner?.clicks ?? 0
                })}
          </h2>
          <div
            role="region"
            aria-labelledby="result"
            tabIndex={0}
            className="result-list flex flex-col gap-6 items-center pt-1 min-h-0 overflow-y-auto pl-1 md:pl-0"
          >
            {finalResults &&
              finalResults.results.length > 1 &&
              (finalResults.results[0].clicks ?? 0) ===
                (finalResults.results[1].clicks ?? 0) && (
                <p className="text-sm md:text-base">
                  {t("Tie broken by player ID")}
                </p>
              )}
            {finalResults?.results.map((user, i) => {
              if (i === 0) return null;

              return (
                <Card
                  key={i}
                  className="w-full sm:w-3/4 text-sm md:text-3xl flex pl-2 pr-4 py-3 md:px-5 md:py-6 justify-between text-primary-500 max-w-2xl"
                >
                  <div>
                    <b className="mr-5">
                      {t("resultPosition", {
                        position: getSuffixPosition(i + 1, t)
                      })}
                    </b>{" "}
                    {labels.get(user.key ?? "") ?? user.username}
                  </div>
                  <b>{user.clicks}</b>
                </Card>
              );
            })}
          </div>
        </div>
        {isHost && (
          <div className="mt-5 flex w-full flex-col gap-3 self-center md:w-80">
            <Button
              className="w-full px-3.5 py-2.5 text-2xl md:p-5 md:text-3xl"
              disabled={!canStart}
              onClick={startRound}
            >
              {t("Rematch")}
            </Button>
            <Button
              className="w-full px-3.5 py-2.5 text-lg md:p-4 md:text-2xl"
              variant="outlined"
              onClick={handleBackToLobby}
            >
              {t("Back to lobby")}
            </Button>
          </div>
        )}
      </div>
    </>
  );
};

export default ResultSection;
