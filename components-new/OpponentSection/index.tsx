import {GameUser} from "@leandrolescano/click-battle-core";
import {getDatabase, ref, update} from "firebase/database";
import React, {useMemo} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {RoomLeaderboard} from "components-new/RoomLeaderboard";
import {useGame} from "contexts/GameContext";
import {compareClassicScores} from "lib/game/compatMaxScores";
import {getDuplicatePlayerLabels} from "lib/game/compatPlayerLabels";

interface OpponentSectionProps {
  localUserKey: string;
  maxUsers: number;
}

function OpponentSection({localUserKey, maxUsers}: OpponentSectionProps) {
  const {t} = useTranslation();
  const {game, isHost} = useGame();
  const db = getDatabase();

  const sortedUsers = useMemo(
    () => [...game.listUsers].sort(compareClassicScores),
    [game.listUsers]
  );

  const kickUser = async (userKey: string | null) => {
    if (userKey && isHost && userKey !== localUserKey && game.key) {
      const userRef = ref(db, `games/${game.key}/listUsers/${userKey}`);
      await update(userRef, {kickOut: true})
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

  const labels = useMemo(
    () => getDuplicatePlayerLabels(game.listUsers),
    [game.listUsers]
  );
  const leaderboardRows = sortedUsers.map((user, index) => {
    const rowKey = getUserKey(user, index);
    const name = labels.get(user.key ?? "") ?? user.username;
    return {
      key: rowKey,
      primary: name,
      secondary: game.ownerUser?.key === user.key ? t("Host") : undefined,
      value: String(user.clicks || 0),
      highlighted: localUserKey === user.key,
      removal:
        isHost && user.key && game.ownerUser.key !== user.key
          ? {
              playerName: name,
              onConfirm: () => kickUser(user.key || null)
            }
          : undefined
    };
  });

  return (
    <div className="w-full md:w-1/2 max-h-full text-sm md:text-3xl px-4 md:px-0 font-medium h-full flex flex-col min-h-0">
      <RoomLeaderboard
        key={game.key}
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
