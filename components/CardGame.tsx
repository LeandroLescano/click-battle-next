import React from "react";
import {useTranslation} from "react-i18next";

import {Lock} from "icons/Lock";
import {User} from "icons/User";
import {Game} from "interfaces";

type CardGameProps = {
  game: Game;
  handleEnterGame: VoidFunction;
  roomNumber: number;
};

export const CardGame = ({
  game,
  handleEnterGame,
  roomNumber
}: CardGameProps) => {
  const {t} = useTranslation();

  return (
    game.ownerUser && (
      <div className="col col-card mb-3">
        <button
          type="button"
          className="card card-room shadow-sm w-100"
          onClick={handleEnterGame}
        >
          <span className="card-body">
            <span className="d-block mb-3">
              <b>
                {game.roomName !== ""
                  ? game.roomName
                  : t("Room N°", {roomName: roomNumber})}
                {game.settings.password ? (
                  <Lock label={t("Password required")} />
                ) : null}
              </b>
            </span>
            <span>
              {t("Owner")}: <br />
              {game.ownerUser?.username}
            </span>
          </span>
          <span className="txt-cant-users">
            <span
              className="d-inline-block mx-1 align-middle"
              aria-hidden="true"
            >
              <User width={16} height={16} />
            </span>
            {game.listUsers
              ? `${Object.keys(game.listUsers).length}/${
                  game.settings.maxUsers
                }`
              : `1/${game.settings.maxUsers}`}
          </span>
        </button>
      </div>
    )
  );
};
