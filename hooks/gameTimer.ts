import {getAuth} from "firebase/auth";
import {getDatabase, ref, runTransaction} from "firebase/database";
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

// A delayed write from an old host must not undo a different phase.
// Keep both controls and results on the last acknowledged server state.
function advanceClassicStatus(
  db: ReturnType<typeof getDatabase>,
  room: string,
  expected: "countdown" | "playing"
) {
  const next = expected === "countdown" ? "playing" : "ended";
  return runTransaction(
    ref(db, `games/${room}/status`),
    (current) => (current === expected ? next : undefined),
    {applyLocally: false}
  );
}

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
  serverNow,
  roomStats
}: {
  disabled?: boolean;
  serverNow: (() => number) | null;
  roomStats?: {current: RoomStats};
}) => {
  const {user: gUser, gameUser, updateGameUser} = useAuth();
  const {game, calculatePosition, localUser, isHost, pendingClicks} = useGame();
  const [remainingTime, setRemainingTime] = useState(game.settings.timer);
  const [countdown, setCountdown] = useState(COUNTDOWN);
  const [failedRound, setFailedRound] = useState<string | null>(null);
  const startingRef = useRef<string | null>(null);
  const observedRoundRef = useRef<string | null>(null);
  const finishingRef = useRef<{
    key: string;
    confirmed: Promise<boolean>;
  } | null>(null);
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

  const needsTime =
    !disabled &&
    (status === "playing" || status === "countdown") &&
    (!serverNow || startMs == null);
  const [missingTime, setMissingTime] = useState<string | null>(null);
  useEffect(() => {
    if (!needsTime) return;
    const timeout = setTimeout(() => setMissingTime(roundKey), 4000);
    return () => clearTimeout(timeout);
  }, [needsTime, roundKey]);

  // On resume a queued pointer event can run before the next timer tick.
  const canClickNow = () =>
    !disabled &&
    status === "playing" &&
    !!serverNow &&
    startMs != null &&
    serverNow() < startMs + (COUNTDOWN + timer) * 1000;

  const [settled, setSettled] = useState<typeof pendingClicks>();
  const waitingForClicks =
    !disabled &&
    status === "ended" &&
    pendingClicks.size > 0 &&
    settled !== pendingClicks;
  useEffect(() => {
    if (!waitingForClicks) return;
    let active = true;
    // The SDK may still include an unconfirmed local increment in "ended".
    // No new clicks are accepted here. Re-read the rendered snapshot once
    // every pending write has either been accepted or rolled back.
    void Promise.allSettled(pendingClicks).then(() => {
      if (active) setSettled(pendingClicks);
    });
    return () => {
      active = false;
    };
  }, [pendingClicks, waitingForClicks]);

  const roundError =
    owner &&
    !disabled &&
    failedRound === roundKey &&
    (status === "playing" || status === "countdown");
  const retryRound = () => {
    if (!roundError) return;
    handledFinishRef.current = null;
    finishingRef.current = null;
    startingRef.current = null;
    setFailedRound(null);
  };

  useEffect(() => {
    if (
      disabled ||
      !serverNow ||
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
      const ms = deadline - serverNow();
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
          void advanceClassicStatus(db, key, "countdown").then(
            ({committed}) => {
              if (!committed) setFailedRound(roundKey);
            },
            () => setFailedRound(roundKey)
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
    serverNow,
    startMs,
    status,
    timer,
    roundKey,
    roundError
  ]);

  useEffect(() => {
    if (
      disabled ||
      !serverNow ||
      roundError ||
      !localUser.key ||
      localUser.key !== gUser?.uid ||
      !game.key
    )
      return;
    if (status !== "ended" && status !== "playing") {
      handledFinishRef.current = null;
    }
    if (!game.startTime && timer !== remainingTime) setRemainingTime(timer);
    if (startMs == null) return;

    const finishKey = [game.key, startMs, localUser.key].join(":");
    if (status === "playing") {
      observedRoundRef.current = finishKey;
      if (
        owner &&
        remainingTime === 0 &&
        finishingRef.current?.key !== finishKey &&
        serverNow() >= startMs + (COUNTDOWN + timer) * 1000
      ) {
        const confirmed = advanceClassicStatus(db, game.key, "playing").then(
          ({committed}) => committed,
          () => false
        );
        finishingRef.current = {key: finishKey, confirmed};
        void confirmed.then((committed) => {
          if (!committed) setFailedRound(roundKey);
        });
      }
      return;
    }
    if (
      status !== "ended" ||
      waitingForClicks ||
      handledFinishRef.current === finishKey
    )
      return;
    handledFinishRef.current = finishKey;

    // Use the first confirmed ended snapshot. A click sent before zero may
    // arrive after the host requests the finish but before the server accepts it.
    const attempt = finishingRef.current;
    const restoreOnly =
      observedRoundRef.current !== finishKey ||
      (owner && attempt?.key !== finishKey);
    // RTDB can roll a rejected lobby/rematch update back to this same
    // result. Restore the podium again without granting another finish.
    observedRoundRef.current = null;
    const {results, localPosition} = calculatePosition(restoreOnly);
    if (restoreOnly) return;
    if (!owner) {
      updateLocalMaxScore(localPosition);
      return;
    }
    if (attempt?.key !== finishKey) return;
    const stats = roomStats?.current;
    const finishedAt = new Date(serverNow());
    void attempt.confirmed.then((committed) => {
      // Two tabs can observe the same finish. Only the one whose
      // transaction succeeded should credit the host or write history.
      if (!committed) return;
      const gameMode = game.gameMode ?? DEFAULT_GAME_MODE;
      const winner = results[0];
      const maxClicks = winner?.clicks ?? 0;
      const startedAt = toGameDate(game.startTime);
      if (stats)
        recordCompletedRound(stats, {
          roundId: `classic:${startMs}`,
          durationSeconds: timer,
          finishedAt,
          maxClicks,
          numberOfUsers: results.length,
          timer,
          gameMode,
          ...(startedAt ? {startedAt} : {}),
          winnerMetric: "clicks",
          winnerScore: maxClicks,
          ...(winner?.username ? {winnerUsername: winner.username} : {})
        });
      trackEvent("game_finish", {gameMode, users: results.length, maxClicks});
      metricCounter("game_finished", undefined, {
        game_mode: gameMode,
        is_host: "1"
      });
      updateLocalMaxScore(localPosition);
    });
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
    serverNow,
    status,
    timer,
    roomStats,
    waitingForClicks,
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

  return {
    remainingTime: needsTime ? 0 : remainingTime,
    canClickNow,
    timeUnavailable: needsTime && missingTime === roundKey,
    countdown,
    roundError,
    retryRound,
    waitingForClicks
  };
};

export default useGameTimer;
