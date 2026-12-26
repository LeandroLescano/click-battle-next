import {getDatabase, ref, serverTimestamp, update} from "firebase/database";
import {useState} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {useGame} from "contexts/GameContext";
import {DEFAULT_GAME_MODE} from "lib/game/gameModes";
import {metricCounter} from "observability/sentry";
import {trackEvent} from "services/analytics";

export function useClassicStart() {
  const {game, isHost} = useGame();
  const {t} = useTranslation();
  const [starting, setStarting] = useState(false);
  const canStart =
    isHost &&
    !starting &&
    game.listUsers.length >= 2 &&
    (game.status === "lobby" || game.status === "ended");

  const startRound = async () => {
    if (!canStart || !game.key) return;
    const isRematch = game.status === "ended";
    const gameMode = game.gameMode ?? DEFAULT_GAME_MODE;
    setStarting(true);
    try {
      await update(ref(getDatabase(), `games/${game.key}`), {
        status: "countdown",
        startTime: serverTimestamp(),
        ...(isRematch
          ? Object.fromEntries(
              game.listUsers.map(({key}) => [`listUsers/${key}/clicks`, 0])
            )
          : {})
      });
    } catch {
      void Swal.fire({
        icon: "error",
        title: t("Couldn't start the game. Try again.")
      });
      return;
    } finally {
      setStarting(false);
    }
    trackEvent("start_game", {
      action: "start_game",
      gameMode,
      users: game.listUsers.length,
      isRematch
    });
    metricCounter("game_started", undefined, {
      game_mode: gameMode,
      is_host: "1"
    });
  };
  return {canStart, startRound};
}
