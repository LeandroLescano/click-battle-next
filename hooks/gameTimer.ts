import {getAuth} from "firebase/auth";
import {getDatabase, ref, set} from "firebase/database";
import {Timestamp} from "firebase/firestore";
import {useEffect, useRef, useState} from "react";

import {useAuth} from "contexts/AuthContext";
import {useGame} from "contexts/GameContext";
import {RoomStats} from "interfaces";
import {getClassicRemainingTime} from "lib/game/classicTimer";
import {mergeMaxScores} from "lib/game/compatMaxScores";
import {DEFAULT_GAME_MODE} from "lib/game/gameModes";
import {metricCounter} from "observability/sentry";
import {trackEvent} from "services/analytics";
import {recordCompletedRound} from "services/rooms";
import {saveScoreChanges} from "services/user";

const COUNTDOWN = 3;

const toGameDate = (value: unknown) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  if (typeof value === "number" || typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
};

const useGameTimer = ({
  disabled = false,
  serverTimeOffset = 0,
  roomStats
}: {
  disabled?: boolean;
  serverTimeOffset?: number;
  roomStats?: {current: RoomStats};
}) => {
  const {user: gUser, gameUser, updateGameUser} = useAuth();
  const {game, calculatePosition, localUser, isHost} = useGame();
  const [remainingTime, setRemainingTime] = useState(game.settings.timer);
  const [countdown, setCountdown] = useState(COUNTDOWN);
  const [failedRound, setFailedRound] = useState<string | null>(null);
  const startingRef = useRef<string | null>(null);
  const observedRoundRef = useRef<string | null>(null);
  const handledFinishRef = useRef<string | null>(null);
  const db = getDatabase();

  useEffect(() => {
    if (disabled || !game) return;

    setRemainingTime((previousRemainingTime) =>
      getClassicRemainingTime({
        previousRemainingTime,
        status: game.status,
        timerSeconds: game.settings.timer
      })
    );
  }, [disabled, game.settings.timer, game.status]);

  const startMs = toGameDate(game.startTime)?.getTime();
  const {
    status,
    key,
    settings: {timer}
  } = game;
  const roundKey = [key, startMs].join(":");
  const owner = isHost && !!gUser?.uid && game.ownerUser?.key === gUser.uid;

  const roundError =
    owner &&
    !disabled &&
    failedRound === roundKey &&
    (status === "playing" || status === "countdown");
  const retryRound = () => {
    if (!roundError) return;
    handledFinishRef.current = null;
    startingRef.current = null;
    setFailedRound(null);
  };

  useEffect(() => {
    if (
      disabled ||
      roundError ||
      startMs == null ||
      (status !== "countdown" && status !== "playing")
    )
      return;
    // Schedule against the server deadline. Background tabs can miss any tick,
    // including the second that would have rendered zero.
    const countingDown = status === "countdown";
    const deadline = startMs + 1000 * (COUNTDOWN + (countingDown ? 0 : timer));
    let timeout: ReturnType<typeof setTimeout>;
    let completed = false;
    const tick = () => {
      if (completed) return;
      clearTimeout(timeout);
      const ms = deadline - Date.now() - serverTimeOffset;
      const seconds = Math.max(0, Math.ceil(ms / 1000));
      if (countingDown) {
        setCountdown(Math.min(COUNTDOWN, seconds));
      } else {
        setRemainingTime(Math.min(timer, seconds));
      }
      if (ms <= 0) {
        completed = true;
        if (countingDown && owner && key && startingRef.current !== roundKey) {
          startingRef.current = roundKey;
          void set(ref(db, `games/${key}/status`), "playing").catch(() =>
            setFailedRound(roundKey)
          );
        }
        return;
      }
      timeout = setTimeout(tick, ms - (seconds - 1) * 1000);
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [
    db,
    disabled,
    key,
    owner,
    serverTimeOffset,
    startMs,
    status,
    timer,
    roundKey,
    roundError
  ]);

  // useEffect for update timer in state and show result
  useEffect(() => {
    if (disabled || roundError) return;
    if (game) {
      if (game.status !== "ended" && game.status !== "playing") {
        handledFinishRef.current = null;
      }

      if (!game.startTime && game.settings.timer !== remainingTime) {
        setRemainingTime(game.settings.timer);
      }

      if (
        !localUser.key ||
        localUser.key !== gUser?.uid ||
        !game.key ||
        startMs == null
      )
        return;
      const finishKey = [game.key, startMs, localUser.key].join(":");
      if (game.status === "playing") observedRoundRef.current = finishKey;
      if (game.status === "ended") {
        if (handledFinishRef.current === finishKey) return;
        handledFinishRef.current = finishKey;
        // On a reload, display standings only. A profile is updated by a
        // player who actually saw this round transition to the ended state.
        const restoreOnly = owner || observedRoundRef.current !== finishKey;
        const {localPosition} = calculatePosition(restoreOnly);
        if (!restoreOnly) {
          updateLocalMaxScore(localPosition);
        }
        return;
      }
      if (owner) {
        // localUser is owner
        if (
          remainingTime === 0 &&
          game.status === "playing" &&
          startMs != null &&
          Date.now() + serverTimeOffset >= startMs + (COUNTDOWN + timer) * 1000
        ) {
          if (handledFinishRef.current === finishKey) return;
          handledFinishRef.current = finishKey;
          const gameMode = game.gameMode ?? DEFAULT_GAME_MODE;

          const {results, localPosition} = calculatePosition();
          const winner = results[0];
          const maxClicks = winner?.clicks ?? 0;

          const startedAt = toGameDate(game.startTime);
          const gamePlayed = {
            roundId: `classic:${startMs}`,
            durationSeconds: game.settings.timer,
            finishedAt: new Date(),
            maxClicks,
            numberOfUsers: game.listUsers.length,
            timer: game.settings.timer,
            gameMode,
            ...(startedAt ? {startedAt} : {}),
            winnerMetric: "clicks" as const,
            winnerScore: maxClicks,
            ...(winner?.username ? {winnerUsername: winner.username} : {})
          };

          // The SDK emits an optimistic "ended" snapshot before the server
          // accepts the transition. History and profile points need the ACK.
          const stats = roomStats?.current;
          void set(ref(db, `games/${game.key}/status`), "ended").then(
            () => {
              if (stats) recordCompletedRound(stats, gamePlayed);
              trackEvent("game_finish", {
                gameMode,
                users: results.length,
                maxClicks
              });
              metricCounter("game_finished", undefined, {
                game_mode: gameMode,
                is_host: "1"
              });

              updateLocalMaxScore(localPosition);
            },
            () => setFailedRound(roundKey)
          );
        }
      }
    }
  }, [
    calculatePosition,
    db,
    disabled,
    game,
    gameUser,
    gUser?.uid,
    owner,
    localUser,
    remainingTime,
    startMs,
    serverTimeOffset,
    timer,
    roomStats,
    roundKey,
    roundError
  ]);

  const updateLocalMaxScore = (position: number) => {
    if (
      !localUser.clicks ||
      !gameUser ||
      !game ||
      getAuth().currentUser?.uid !== gUser?.uid
    )
      return;
    const score = {
      clicks: localUser.clicks,
      time: game.settings.timer,
      date: Timestamp.now()
    };
    const earned =
      position > 0 ? Math.max(0, game.listUsers.length - position) : 0;
    const maxScores = mergeMaxScores(gameUser.maxScores, [score]);
    if (gameUser.key && gUser && !gUser.isAnonymous) {
      void saveScoreChanges(gameUser.key, [score], {earned}).catch(() => {
        metricCounter("profile_score_save_error");
      });
    }
    updateGameUser({maxScores, points: (gameUser.points ?? 0) + earned});
  };

  return {remainingTime, countdown, roundError, retryRound};
};

export default useGameTimer;
