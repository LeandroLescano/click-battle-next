import {GameUser} from "@leandrolescano/click-battle-core";
import {getDatabase, ref, update} from "firebase/database";
import {useParams} from "next/navigation";
import React, {useMemo} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {RoomLeaderboard} from "components-new/RoomLeaderboard";
import {useGame} from "contexts/GameContext";

import "./styles.scss";

interface OpponentSectionProps {
  localUserKey: string;
  maxUsers: number;
}

function OpponentSection({localUserKey, maxUsers}: OpponentSectionProps) {
  const {t} = useTranslation();
  const {game, isHost} = useGame();
  const db = getDatabase();
  const {gameID} = useParams();

  const sortedUsers = useMemo(
    () => [...game.listUsers].sort((a, b) => (b.clicks || 0) - (a.clicks || 0)),
    [game.listUsers]
  );

  const kickUser = (userKey: string | null) => {
    if (userKey) {
      const userRef = ref(db, `games/${gameID}/listUsers/${userKey}`);
      update(userRef, {kickOut: true})
        .then(() => {
          Swal.fire({
            title: t("The player was removed."),
            icon: "success",
            toast: true,
            showConfirmButton: false,
            position: "bottom-end",
            timer: 2500
          });
        })
        .catch(() => {
          void Swal.fire({
            icon: "error",
            title: t("Could not remove the player. Try again.")
          });
        });
    }
  };

  const leaderboardRows = sortedUsers.map((user, index) => {
    const rowKey = getUserKey(user, index);
    return {
      key: rowKey,
      primary: user.username,
      secondary: game.ownerUser?.key === user.key ? t("Host") : undefined,
      value: String(user.clicks || 0),
      highlighted: localUserKey === user.key,
      action:
        isHost && user.key && game.ownerUser.key !== user.key
          ? {
              label: t("Kick"),
              onClick: () => {
                kickUser(user.key || null);
              }
            }
          : undefined
    };
  });

  return (
    <div className="w-full md:w-1/2 max-h-full text-sm md:text-3xl px-4 md:px-0 font-medium h-full flex flex-col min-h-0">
      <RoomLeaderboard
        title={`${t("Players")} (${game.listUsers.length}/${maxUsers})`}
        leftLabel={t("Name")}
        rightLabel={t("Clicks")}
        rows={leaderboardRows}
        flipKey={leaderboardRows.map((row) => row.key).join("|")}
      />
    </div>
  );
}

const getUserKey = (user: GameUser, index: number) =>
  user.key || user.username || `user-${index}`;

export default OpponentSection;
