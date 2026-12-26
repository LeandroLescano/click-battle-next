import {GameUser} from "@leandrolescano/click-battle-core";
import {getDatabase, ref, update} from "firebase/database";
import {useParams} from "next/navigation";
import {memo} from "react";
import {Flipped, Flipper} from "react-flip-toolkit";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {useGame} from "contexts/GameContext";

interface Props {
  countPositions: {
    count: number;
    list: GameUser[];
  };
  localUserKey: string;
}

const OpponentList = ({countPositions, localUserKey}: Props) => {
  const pathIdGame = useParams()?.roomGame;
  const db = getDatabase();
  const {t} = useTranslation();
  const {isHost} = useGame();

  const kickUser = (userKey: string | null) => {
    if (userKey) {
      const userRef = ref(db, `games/${pathIdGame}/listUsers/${userKey}`);
      update(userRef, {kickOut: true}).then(() => {
        Swal.fire({
          title: t("The player was removed."),
          icon: "success",
          toast: true,
          showConfirmButton: false,
          position: "bottom-end",
          timer: 2500
        });
      });
    }
  };

  const FlipItem = ({
    username,
    userKey
  }: {
    username: string;
    userKey: string;
  }) => {
    return (
      <Flipped key={userKey} flipId={userKey}>
        <div className="visitor-container">
          <div
            className={`row row-user ${
              localUserKey === userKey && "local-row"
            }`}
          >
            <div className="col text-start">{username}</div>
            {isHost && userKey && localUserKey !== userKey && (
              <button
                type="button"
                className="col-auto btn-kick"
                onClick={() => {
                  kickUser(userKey || null);
                }}
              >
                {t("Kick")}
              </button>
            )}
          </div>
        </div>
      </Flipped>
    );
  };

  return (
    <Flipper flipKey={countPositions.count}>
      {countPositions.list.map((user, i) => {
        return (
          <FlipItem username={user.username} key={i} userKey={user.key || ""} />
        );
      })}
    </Flipper>
  );
};

export default memo(OpponentList);
