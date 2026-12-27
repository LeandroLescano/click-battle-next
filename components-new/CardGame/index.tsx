import React from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {Lock} from "icons/Lock";
import {User} from "icons/User";
import {Game} from "interfaces";
import {getGameModeLabel} from "lib/game/gameModes";

type CardGameProps = {
  game: Game;
  handleEnterGame: VoidFunction;
  roomNumber: number;
  full: boolean;
};

export const CardGame = ({
  game,
  handleEnterGame,
  roomNumber,
  full
}: CardGameProps) => {
  const {t} = useTranslation();

  return (
    game.ownerUser && (
      <Button
        onClick={handleEnterGame}
        variant="card"
        disabled={full}
        className="min-h-[96px] w-full md:min-h-[124px] md:w-64"
      >
        <div className="flex h-full min-w-0 flex-col justify-between gap-2 text-left md:gap-3">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="flex items-center text-lg font-bold leading-tight md:text-2xl">
                <span className="min-w-0 line-clamp-2 [overflow-wrap:anywhere]">
                  {game.roomName !== ""
                    ? game.roomName
                    : t("Room N°", {roomName: roomNumber})}
                </span>
                {game.settings.password && (
                  <Lock label={t("Password required")} />
                )}
              </p>
              <span className="mt-0.5 line-clamp-2 [overflow-wrap:anywhere] text-base leading-tight md:mt-1 md:text-lg">
                {t("Owner")}: {game.ownerUser?.username}
              </span>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary-300 bg-primary-50/50 px-1.5 py-0.5 text-base font-bold leading-none text-primary-500 md:gap-2 md:bg-transparent">
              <span className="md:hidden">
                <User width={16} height={16} />
              </span>
              <span className="hidden md:inline-flex">
                <User />
              </span>
              {`${game.listUsers.length || 1}/${game.settings.maxUsers}`}
            </span>
          </div>

          <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
            <span className="inline-flex max-w-full rounded-full border border-primary-300 bg-primary-50 px-2 py-0.5 text-sm font-bold uppercase leading-none tracking-[0.08em] text-primary-500 md:py-1 md:tracking-[0.12em]">
              <span className="truncate">
                {getGameModeLabel(t, game.gameMode)}
              </span>
            </span>
            {full && (
              <span className="text-base font-bold leading-tight text-primary-600">
                {t("Room is full")}
              </span>
            )}
          </div>
        </div>
      </Button>
    )
  );
};
