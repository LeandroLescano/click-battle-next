"use client";

import {GameUser} from "@leandrolescano/click-battle-core";
import {
  getDatabase,
  remove,
  ref,
  runTransaction,
  serverTimestamp,
  update
} from "firebase/database";
import type {TFunction} from "i18next";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent
} from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {RoomLeaderboard} from "components-new/RoomLeaderboard";
import {useAuth} from "contexts/AuthContext";
import {useGame} from "contexts/GameContext";
import {ReactionInputType, ReactionResult, RoomStats} from "interfaces";
import {getDuplicatePlayerLabels} from "lib/game/compatPlayerLabels";
import {reactionClock} from "lib/game/compatReactionClock";
import {
  canRankReaction,
  compareReactionTimes
} from "lib/game/compatReactionSummary";
import {
  DEFAULT_REACTION_SYNC_BUFFER_MS,
  MAX_REACTION_DELAY_MS,
  MIN_REACTION_DELAY_MS,
  MIN_PLAUSIBLE_REACTION_MS,
  buildReactionResultList,
  createReactionRound,
  getReactionWinner,
  getReactionRound,
  getReactionWindowMs,
  haveAllPlayersReacted,
  nextReactionRoundId
} from "lib/game/reactionBattle";
import {useServerTimeOffset} from "lib/game/serverTimeOffset";
import {metricCounter} from "observability/sentry";
import {trackEvent} from "services/analytics";
import {recordCompletedRound} from "services/rooms";
import {getSuffixPosition} from "utils/string";

type ReactionBattleProps = {
  idGame: string;
  localUser: GameUser;
  roomStats?: {current: RoomStats};
};

type StagePlayer = {
  playerKey: string;
  username: string;
  status: ReactionResult["status"];
  reactionMs?: number;
  inputType?: ReactionInputType;
};

type ReactionActionState = {
  className: string;
  disabled?: boolean;
  label: string;
  loading?: boolean;
  onClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  onPointerDown?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  secondaryAction?: {
    className: string;
    label: string;
    onClick: () => void;
  };
};

const ReactionBattle = ({
  idGame,
  localUser,
  roomStats
}: ReactionBattleProps) => {
  const db = getDatabase();
  const {
    offsetMs: serverTimeOffset,
    isReady: isServerTimeReady,
    localNow
  } = useServerTimeOffset();
  const {t} = useTranslation();
  const {user, gameUser} = useAuth();
  const {game: currentGame, isHost, setGame} = useGame();
  const session = getReactionRound(currentGame);
  const localPlayerKey = user?.uid || localUser?.key || "";
  const [publicSeat, setPublicSeat] = useState<{
    room?: string | null;
    uid: string;
  } | null>(null);
  const publishWin = Boolean(
    localPlayerKey &&
    currentGame.key &&
    publicSeat?.uid === localPlayerKey &&
    publicSeat.room === currentGame.key
  );
  const signalShownAtRef = useRef<number | null>(null);
  const signalShownAtPerformanceRef = useRef<number | null>(null);
  const visibleRound = useRef<string | null>(null);
  const transitionRef = useRef<string | null>(null);
  const retried = useRef(new Set<string>());
  const recordedRoundId = useRef<string | null>(null);
  const [finishedRound, setFinishedRound] = useState<string | null>(null);
  const [failedStatus, setFailedStatus] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const [, refreshClock] = useReducer((n) => n + 1, 0);
  const [submitting, setSubmitting] = useState(false);
  const [pendingTransition, setPendingTransition] = useState<string | null>(
    null
  );
  const [transitionError, setTransitionError] = useState<string | null>(null);
  const isRoundFinished = session?.status === "ended";

  const reactionWindowMs =
    session?.windowMs ?? getReactionWindowMs(currentGame.modeSettings);
  const {phase, nextAt} = reactionClock(
    session,
    isServerTimeReady ? localNow() + serverTimeOffset : null
  );
  const isSignalConfirmed = phase === "open";
  const timedOut = phase === "closing" || phase === "expired";
  const signalAt = session?.signalAt ?? null;
  const activeRoundId = session?.roundId ?? null;
  const isWaitingForOpponent = currentGame.listUsers.length < 2;
  const telemetryTags = useMemo(
    () => ({
      game_mode: "reaction",
      is_host: isHost ? "1" : "0"
    }),
    [isHost]
  );

  const labels = useMemo(
    () => getDuplicatePlayerLabels(currentGame.listUsers),
    [currentGame.listUsers]
  );
  const participantResults = useMemo(
    () =>
      buildReactionResultList(currentGame.listUsers, session?.results).sort(
        (left, right) => {
          const leftScore =
            left.status === "valid"
              ? (left.reactionMs ?? Number.MAX_SAFE_INTEGER)
              : Number.MAX_SAFE_INTEGER;
          const rightScore =
            right.status === "valid"
              ? (right.reactionMs ?? Number.MAX_SAFE_INTEGER)
              : Number.MAX_SAFE_INTEGER;

          if (leftScore !== rightScore) {
            return leftScore - rightScore;
          }

          const leftPriority = getStatusPriority(left.status);
          const rightPriority = getStatusPriority(right.status);

          if (leftPriority !== rightPriority) {
            return leftPriority - rightPriority;
          }

          if (left.status === "valid" && right.status === "valid")
            return compareReactionTimes(left, right);
          return left.username.localeCompare(right.username);
        }
      ),
    [currentGame.listUsers, session?.results]
  );

  const localResult = localPlayerKey
    ? session?.results?.[localPlayerKey]
    : undefined;
  const winner = useMemo(
    () => getReactionWinner(currentGame.listUsers, session?.results),
    [currentGame.listUsers, session?.results]
  );
  const winnerReactionMs = winner?.reactionMs ?? null;
  const winnerLabel = winner
    ? (labels.get(winner.playerKey) ?? winner.username)
    : undefined;
  const isLocalWinner = winner?.playerKey === localPlayerKey;
  const validResults = participantResults.filter(
    (player) =>
      player.status === "valid" && typeof player.reactionMs === "number"
  );
  const nextValidResult = isLocalWinner ? validResults[1] : null;
  const localWinnerGapMs =
    isLocalWinner &&
    typeof winnerReactionMs === "number" &&
    typeof nextValidResult?.reactionMs === "number"
      ? Math.max(0, nextValidResult.reactionMs - winnerReactionMs)
      : null;
  const localPlacement = participantResults.findIndex(
    (player) => player.playerKey === localPlayerKey
  );
  const localPlacementLabel =
    localPlacement >= 0 ? getSuffixPosition(localPlacement + 1, t) : null;
  const localGapMs =
    !isLocalWinner &&
    localResult?.status === "valid" &&
    typeof localResult.reactionMs === "number" &&
    typeof winnerReactionMs === "number"
      ? Math.max(0, localResult.reactionMs - winnerReactionMs)
      : null;

  const recordRoundFinished = useCallback(() => {
    if (
      !activeRoundId ||
      !signalAt ||
      recordedRoundId.current === activeRoundId
    ) {
      return;
    }

    recordedRoundId.current = activeRoundId;

    const finalResults = buildReactionResultList(
      currentGame.listUsers,
      session?.results
    );
    const validResults = finalResults.filter(
      (result) =>
        result.status === "valid" && typeof result.reactionMs === "number"
    );
    const falseStarts = finalResults.filter(
      (result) => result.status === "false-start"
    );
    const noReactions = finalResults.filter(
      (result) => result.status === "waiting" || result.status === "unavailable"
    );
    const fastestReactionMs = winner?.reactionMs ?? null;

    trackEvent("game_finish", {
      falseStarts: falseStarts.length,
      fastestReactionMs,
      gameMode: "reaction",
      reactionWindowMs,
      users: currentGame.listUsers.length,
      validReactions: validResults.length
    });
    metricCounter("game_finished", undefined, {
      ...telemetryTags,
      has_winner: Boolean(winner)
    });

    if (!isHost) {
      return;
    }

    const startedAtMs =
      signalAt - (session?.syncBufferMs ?? 0) - (session?.signalDelayMs ?? 0);
    const startedAt =
      startedAtMs > 0 && Number.isFinite(startedAtMs)
        ? new Date(startedAtMs)
        : undefined;
    const gamePlayed = {
      roundId: activeRoundId,
      clickInputs: finalResults.filter((result) => result.inputType === "click")
        .length,
      durationSeconds: reactionWindowMs / 1000,
      falseStarts: falseStarts.length,
      finishedAt: new Date(),
      fastestReactionMs,
      gameMode: "reaction" as const,
      keyInputs: finalResults.filter((result) => result.inputType === "key")
        .length,
      maxClicks: 0,
      noReactions: noReactions.length,
      numberOfUsers: currentGame.listUsers.length,
      reactionWindowMs,
      ...(startedAt ? {startedAt} : {}),
      tapInputs: finalResults.filter((result) => result.inputType === "tap")
        .length,
      timer: reactionWindowMs / 1000,
      validReactions: validResults.length,
      winnerMetric: "reactionMs" as const,
      winnerScore: fastestReactionMs,
      ...(winner?.publishWin === true && winner.username
        ? {winnerUsername: winner.username}
        : {})
    };

    if (roomStats)
      recordCompletedRound(roomStats.current, {
        ...gamePlayed,
        eligible: canRankReaction(gamePlayed)
      });
  }, [
    activeRoundId,
    session?.syncBufferMs,
    session?.signalDelayMs,
    currentGame.listUsers,
    isHost,
    reactionWindowMs,
    roomStats,
    session?.results,
    signalAt,
    telemetryTags,
    winner
  ]);

  const logReactionInput = useCallback(
    (result: ReactionResult) => {
      trackEvent("reaction_input", {
        gameMode: "reaction",
        inputType: result.inputType,
        reactionMs: result.reactionMs ?? null,
        resultStatus: result.status
      });
      metricCounter("reaction_input", undefined, {
        ...telemetryTags,
        input_type: result.inputType ?? "unknown",
        result_status: result.status
      });
    },
    [telemetryTags]
  );

  // Wake only at a boundary, including expiry on a guest whose host is offline.
  // Re-check the clock when a browser fires a timer slightly early.
  useEffect(() => {
    if (nextAt === null) return;
    let timer: number | undefined;
    const wake = () => {
      const delay = nextAt - (localNow() + serverTimeOffset);
      if (delay <= 0) refreshClock();
      else
        timer = window.setTimeout(
          wake,
          Math.min(2_147_483_647, Math.ceil(delay))
        );
    };
    wake();
    return () => window.clearTimeout(timer);
  }, [nextAt, serverTimeOffset, localNow]);

  useLayoutEffect(() => {
    if (visibleRound.current !== activeRoundId) {
      visibleRound.current = activeRoundId;
      retried.current.clear();
      signalShownAtRef.current = null;
      signalShownAtPerformanceRef.current = null;
      submittingRef.current = false;
      setSubmitting(false);
      setFailedStatus(null);
      setTransitionError(null);
    }
    // Do not charge the player for the host's transaction or delivery latency.
    if (
      isSignalConfirmed &&
      !localResult &&
      signalShownAtRef.current === null
    ) {
      signalShownAtRef.current = localNow();
      signalShownAtPerformanceRef.current = performance.now();
    }
  }, [activeRoundId, isSignalConfirmed, localResult, localNow]);

  useEffect(() => {
    if (localResult || !activeRoundId || isRoundFinished) {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [activeRoundId, localResult, isRoundFinished]);

  useEffect(() => {
    if (isRoundFinished) {
      setFailedStatus(null);
      setTransitionError(null);
    }
  }, [isRoundFinished]);

  const allResponded = Boolean(
    session && haveAllPlayersReacted(currentGame.listUsers, session.results)
  );
  const nextStatus =
    allResponded || phase === "expired"
      ? "ended"
      : phase === "confirming"
        ? "signal"
        : null;

  // A single interruption must not keep everyone waiting on the host.
  // Only retry the same guarded status write, never a result or a start.
  useEffect(() => {
    if (!failedStatus || !activeRoundId || pendingTransition) return;
    if (
      !isHost ||
      isRoundFinished ||
      (failedStatus === "signal" && session?.status === "signal")
    ) {
      setFailedStatus(null);
      setTransitionError(null);
      return;
    }
    if (failedStatus !== nextStatus || retried.current.has(failedStatus))
      return;
    const timer = window.setTimeout(() => {
      retried.current.add(failedStatus);
      setFailedStatus(null);
      setTransitionError(null);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    activeRoundId,
    failedStatus,
    isHost,
    isRoundFinished,
    nextStatus,
    pendingTransition,
    session?.status
  ]);

  useEffect(() => {
    if (
      !isHost ||
      !activeRoundId ||
      isRoundFinished ||
      !nextStatus ||
      pendingTransition ||
      failedStatus === nextStatus
    )
      return;
    const operation = activeRoundId + ":" + nextStatus;
    if (transitionRef.current === operation) return;
    transitionRef.current = operation;
    setPendingTransition(nextStatus);
    setTransitionError(null);
    setFailedStatus(null);
    void runTransaction(
      ref(db, `games/${idGame}/reactionRounds/${activeRoundId}/status`),
      (current) => {
        if (current === nextStatus) return current;
        if (
          current === "scheduled" ||
          (nextStatus === "ended" && current === "signal")
        )
          return nextStatus;
        return undefined;
      },
      {applyLocally: false}
    )
      .then(({committed}) => {
        if (!committed) throw Error("Reaction transition not committed");
        if (nextStatus === "ended") setFinishedRound(activeRoundId);
      })
      .catch(() => {
        transitionRef.current = null;
        if (visibleRound.current !== activeRoundId) return;
        setFailedStatus(nextStatus);
        setTransitionError(t("Unable to update the round. Try again."));
      })
      .finally(() => setPendingTransition(null));
  }, [
    activeRoundId,
    db,
    failedStatus,
    idGame,
    isHost,
    isRoundFinished,
    nextStatus,
    pendingTransition,
    t
  ]);

  // The listener can receive an opponent's last result while the host is
  // waiting for the final write. Record the confirmed state, not an old closure.
  useEffect(() => {
    if (
      isHost &&
      activeRoundId &&
      finishedRound === activeRoundId &&
      isRoundFinished
    ) {
      recordRoundFinished();
    }
  }, [
    activeRoundId,
    finishedRound,
    isHost,
    isRoundFinished,
    recordRoundFinished
  ]);

  const handleStartRound = async () => {
    if (!isServerTimeReady || pendingTransition) {
      return;
    }

    const signalDelayMs =
      MIN_REACTION_DELAY_MS +
      Math.floor(
        Math.random() * (MAX_REACTION_DELAY_MS - MIN_REACTION_DELAY_MS)
      );
    const signalAtMs =
      localNow() +
      serverTimeOffset +
      DEFAULT_REACTION_SYNC_BUFFER_MS +
      signalDelayMs;

    const roundId = nextReactionRoundId();
    const nextRound = {
      ...createReactionRound({
        roundId,
        signalAt: signalAtMs,
        signalDelayMs,
        syncBufferMs: DEFAULT_REACTION_SYNC_BUFFER_MS,
        windowMs: reactionWindowMs
      }),
      createdAt: serverTimestamp()
    };

    setPendingTransition("start");
    setTransitionError(null);
    let roundCreated = false;
    try {
      await update(
        ref(db, `games/${idGame}/reactionRounds/${roundId}`),
        nextRound
      );
      roundCreated = true;
      const {committed} = await runTransaction(
        ref(db, `games/${idGame}/reactionCurrentRoundId`),
        (current) => {
          if (!current || current === activeRoundId) return roundId;
          return;
        },
        {applyLocally: false}
      );
      if (!committed) throw new Error("Reaction round already active");
    } catch {
      if (roundCreated) {
        await remove(
          ref(db, `games/${idGame}/reactionRounds/${roundId}`)
        ).catch(() => undefined);
      }
      setTransitionError(t("Unable to start the round. Try again."));
      return;
    } finally {
      setPendingTransition(null);
    }
    trackEvent("start_game", {
      action: "start_game",
      gameMode: "reaction",
      isRematch: Boolean(activeRoundId),
      reactionWindowMs,
      users: currentGame.listUsers.length
    });
    metricCounter("game_started", undefined, telemetryTags);
  };

  const handleReturnToLobby = async () => {
    if (pendingTransition) return;
    setPendingTransition("lobby");
    setTransitionError(null);
    try {
      const {committed} = await runTransaction(
        ref(db, `games/${idGame}/reactionCurrentRoundId`),
        (current) => (current === activeRoundId ? null : undefined),
        {applyLocally: false}
      );
      if (!committed) throw new Error("Reaction round changed");
      setGame({
        reactionCurrentRoundId: null,
        reactionRounds: {},
        status: "lobby"
      });
    } catch {
      setTransitionError(t("Unable to return to the lobby. Try again."));
    } finally {
      setPendingTransition(null);
    }
  };

  const handleKickUser = async (playerKey: string) => {
    setTransitionError(null);
    try {
      await update(ref(db, `games/${idGame}/listUsers/${playerKey}`), {
        kickOut: true
      });
    } catch {
      setTransitionError(t("Could not remove the player. Try again."));
    }
  };

  const persistResult = useCallback(
    async (result: ReactionResult) => {
      if (!session || !localPlayerKey) return;

      if (!activeRoundId) return;
      const {committed} = await runTransaction(
        ref(
          db,
          `games/${idGame}/reactionRounds/${activeRoundId}/results/${localPlayerKey}`
        ),
        (current) => (current === null ? result : undefined),
        {applyLocally: false}
      );
      if (!committed) throw new Error("Reaction result already submitted");
    },
    [activeRoundId, db, idGame, localPlayerKey, session]
  );

  const handleReactionInput = useCallback(
    async (inputType: ReactionInputType) => {
      if (
        !session ||
        !localPlayerKey ||
        !gameUser?.username ||
        localResult ||
        submittingRef.current ||
        !isServerTimeReady ||
        visibleRound.current !== session.roundId
      )
        return;

      const clickedAt = localNow();
      const clickedAtPerformance = performance.now();
      // A suspended tab can receive input before its expiry timer runs.
      const currentPhase = reactionClock(
        session,
        clickedAt + serverTimeOffset
      ).phase;
      if (phase !== currentPhase || (phase !== "armed" && phase !== "open"))
        return;
      const base = {
        playerKey: localPlayerKey,
        username: gameUser.username,
        clickedAt,
        inputType
      };
      let result: ReactionResult;
      if (phase === "armed") {
        result = {...base, status: "false-start"};
      } else {
        if (
          signalShownAtRef.current === null ||
          signalShownAtPerformanceRef.current === null
        )
          return;
        const reactionMs = Math.round(
          Math.max(
            MIN_PLAUSIBLE_REACTION_MS,
            clickedAtPerformance - signalShownAtPerformanceRef.current
          )
        );
        if (reactionMs > session.windowMs) return;
        result = {
          ...base,
          status: "valid",
          ...(publishWin ? {publishWin: true} : {}),
          signalShownAt: signalShownAtRef.current,
          reactionMs
        };
      }

      submittingRef.current = true;
      setSubmitting(true);
      setTransitionError(null);
      try {
        await persistResult(result);
        logReactionInput(result);
      } catch {
        if (visibleRound.current !== session.roundId) return;
        submittingRef.current = false;
        setSubmitting(false);
        setTransitionError(t("Unable to save your reaction. Try again."));
      }
    },
    [
      gameUser?.username,
      isServerTimeReady,
      localNow,
      localPlayerKey,
      localResult,
      logReactionInput,
      persistResult,
      phase,
      publishWin,
      serverTimeOffset,
      session,
      t
    ]
  );

  const handleReactionPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (event.button !== 0) {
      return;
    }

    void handleReactionInput(event.pointerType === "mouse" ? "click" : "tap");
  };

  // The shortcut must use the just-painted phase from the first signal.
  // A passive effect can leave a frame with no listener or the prior one.
  useLayoutEffect(() => {
    if (
      !session ||
      localResult ||
      isRoundFinished ||
      (phase !== "armed" && phase !== "open")
    ) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        !isReactionKey(event) ||
        ownsKeyboardInput(event.target)
      ) {
        return;
      }

      event.preventDefault();
      if (!event.repeat) void handleReactionInput("key");
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleReactionInput, isRoundFinished, localResult, phase, session]);

  const resultSummary = (() => {
    if (session?.status === "ended") {
      if (localResult?.status === "false-start") {
        return t("You clicked too early");
      }

      if (localResult?.status === "valid") {
        return getReactionSummary(localResult, t);
      }

      if (!localResult) {
        return t("No reaction this round");
      }

      if (typeof winnerReactionMs === "number") {
        return t("Winning reaction was n ms", {ms: winnerReactionMs});
      }

      return t("No valid reaction");
    }
  })();

  const subtitle = (() => {
    if (session?.status === "ended") {
      if (typeof localWinnerGapMs === "number") {
        return t("You won by n ms", {ms: localWinnerGapMs});
      }

      if (isLocalWinner && typeof winnerReactionMs === "number") {
        return t("Only valid reaction");
      }

      if (typeof localGapMs === "number") {
        return t("You were n ms slower", {ms: localGapMs});
      }

      if (typeof winnerReactionMs === "number") {
        return t("Winning reaction was n ms", {ms: winnerReactionMs});
      }

      return t("Fastest click after the signal wins");
    }

    if (localResult?.status === "valid") {
      return getReactionSummary(localResult, t);
    }

    if (localResult?.status === "false-start") {
      return t("You clicked too early");
    }

    if (isWaitingForOpponent) {
      return t("Fastest click after the signal wins");
    }

    if (session?.status === "scheduled" || session?.status === "signal") {
      return t("Click early and this round is lost");
    }

    return t("Fastest click after the signal wins");
  })();

  const canStart =
    isHost &&
    isServerTimeReady &&
    !pendingTransition &&
    currentGame.listUsers.length >= 2;
  const primaryActionClasses =
    "h-full w-full px-6 py-5 text-2xl md:px-8 md:py-6 md:text-4xl";
  const signalActionTone =
    "!bg-primary-300 !border-primary-200 !text-primary-100 dark:!bg-primary-300 dark:!border-primary-100 dark:!text-primary-100";
  const idleActionTone =
    "!bg-primary-100 !border-primary-300 !text-primary-500 dark:!bg-primary-700 dark:!border-primary-300 dark:!text-primary-100";
  const falseStartActionTone =
    "!bg-primary-100 !border-rose-300 !text-rose-700 dark:!bg-primary-700 dark:!border-rose-400 dark:!text-rose-100";
  const actionState: ReactionActionState = (() => {
    if (isRoundFinished && isHost) {
      return {
        className:
          "h-full w-full px-4 py-3 text-xl md:px-6 md:py-4 md:text-3xl",
        disabled: Boolean(pendingTransition),
        label: t("Rematch"),
        onClick: handleStartRound,
        secondaryAction: {
          className:
            "reaction-battle-secondary-action h-full w-full px-4 py-3 text-lg md:px-5 md:py-4 md:text-2xl",
          label: t("Back to lobby"),
          onClick: handleReturnToLobby
        }
      };
    }

    if (isRoundFinished) {
      return {
        className: primaryActionClasses,
        disabled: true,
        label: t("Host starts the next round")
      };
    }

    if (!session) {
      return {
        className: primaryActionClasses,
        disabled: !canStart,
        label: isHost
          ? isServerTimeReady
            ? t("Start reaction round")
            : t("Synchronizing game clock...")
          : t("Waiting for host"),
        onClick: isHost && canStart ? handleStartRound : undefined
      };
    }

    if (localResult?.status === "false-start") {
      return {
        className: `${primaryActionClasses} ${falseStartActionTone}`,
        disabled: true,
        label: t("False start")
      };
    }

    if (localResult?.status === "valid") {
      return {
        className: primaryActionClasses,
        disabled: true,
        label: t("Locked in")
      };
    }

    return {
      className: `${primaryActionClasses} ${
        isSignalConfirmed ? signalActionTone : idleActionTone
      } ${
        isSignalConfirmed
          ? "reaction-battle-action--signal"
          : "reaction-battle-action--armed"
      }`,
      disabled:
        submitting ||
        !localPlayerKey ||
        !session ||
        session.status === "ended" ||
        (phase !== "armed" && !isSignalConfirmed),
      label: timedOut
        ? t("No reaction this round")
        : isSignalConfirmed
          ? t("Click!")
          : t("Stay ready..."),
      loading: submitting,
      onPointerDown: handleReactionPointerDown,
      onClick: (event) => {
        // Assistive activation can arrive without a pointerdown. A real
        // pointer release must never submit a late or duplicate score.
        if (event.detail === 0) void handleReactionInput("click");
      }
    };
  })();

  const stageFrameTone = (() => {
    return "border-primary-300 bg-primary-100 text-primary-500 dark:bg-primary-700 dark:text-primary-100";
  })();

  const stageMotionClass = (() => {
    if (isRoundFinished) {
      return "reaction-battle-stage--result";
    }

    if (localResult?.status === "false-start") {
      return "reaction-battle-stage--false";
    }

    if (isSignalConfirmed) {
      return "reaction-battle-stage--signal";
    }

    if (localResult?.status === "valid") {
      return "reaction-battle-stage--locked";
    }

    return "reaction-battle-stage--idle";
  })();

  const arenaPhase = (() => {
    if (isRoundFinished) return "result";
    if (!session) return "lobby";
    if (isSignalConfirmed && !localResult) return "signal";
    if (localResult) return "submitted";
    return "ready";
  })();
  const phaseSteps = [
    {key: "lobby", label: t("Lobby")},
    {key: "ready", label: t("Get ready")},
    {key: "signal", label: t("Signal")},
    {key: "result", label: t("Result")}
  ];
  const reactionWindowSecondsLabel = `${Number(
    (reactionWindowMs / 1000).toFixed(1)
  )} s`;
  const activeStepIndex =
    arenaPhase === "lobby"
      ? 0
      : arenaPhase === "ready"
        ? 1
        : arenaPhase === "signal"
          ? 2
          : 3;
  const arenaEyebrow = (() => {
    if (session?.status === "ended") return t("Result");
    if (!session) return isHost ? t("Round setup") : t("Game lobby");
    if (localResult?.status === "false-start") return t("False start");
    if (localResult?.status === "valid") return t("You're locked in");
    if (timedOut) return t("Result");
    if (isSignalConfirmed) return t("Click now");
    return t("Get ready");
  })();
  const arenaMessage = (() => {
    if (session?.status === "ended") {
      if (winnerLabel) return winnerLabel;
      return t("No valid reaction");
    }

    if (!session) {
      if (isWaitingForOpponent) return t("Waiting for opponents...");
      if (isHost && !isServerTimeReady) {
        return t("Synchronizing game clock...");
      }
      return isHost ? t("Reaction Battle ready") : t("Stay ready");
    }

    if (localResult?.status === "false-start") {
      return t("False start");
    }

    if (localResult?.status === "valid") {
      return t("Locked in");
    }

    if (timedOut) return t("No reaction this round");
    return isSignalConfirmed ? t("Click!") : t("Do not click yet");
  })();
  const arenaDetail = (() => {
    if (session?.status === "ended") {
      return (
        resultSummary ?? subtitle ?? t("Fastest click after the signal wins")
      );
    }

    if (!session) {
      if (isWaitingForOpponent) return t("Fastest click after the signal wins");
      if (isHost && !isServerTimeReady) {
        return t("Waiting for a secure clock connection before starting.");
      }
      return isHost
        ? t("Trigger the countdown when everyone is ready")
        : t("Host starts the round");
    }

    if (localResult?.status === "false-start") {
      return t("You clicked too early");
    }

    if (localResult?.status === "valid") {
      return getReactionSummary(localResult, t);
    }

    if (timedOut) return t("Fastest click after the signal wins");
    if (isSignalConfirmed) return t("React with click, tap, or Space");
    return t("Click, tap, or press Space after the signal");
  })();

  const overlayTag = (() => {
    if (!session || session.status !== "ended") return null;
    if (localResult?.status === "false-start") return t("False start");
    if (isLocalWinner && winner) {
      return t("Reaction winner", {name: winnerLabel});
    }
    if (localPlacementLabel) {
      return t("resultPosition", {position: localPlacementLabel});
    }
    if (winner) {
      return t("Reaction winner", {name: winnerLabel});
    }
    return t("No valid reaction");
  })();
  const localReactionSummary =
    isRoundFinished &&
    localResult?.status === "valid" &&
    typeof localResult.reactionMs === "number"
      ? getReactionSummary(localResult, t)
      : null;

  const leaderboardRows = participantResults.map((player, index) => {
    const isLocal = player.playerKey === localPlayerKey;
    const isRoomHost = currentGame.ownerUser?.key === player.playerKey;
    const name = labels.get(player.playerKey) ?? player.username;
    const status = getResultStatus(player, t, isRoundFinished);

    return {
      key: player.playerKey,
      primary: `${index + 1}. ${name}`,
      secondary: [isRoomHost ? t("Host") : null, status]
        .filter(Boolean)
        .join(" · "),
      value: getResultMsLabel(player, t),
      highlighted: isLocal,
      muted: player.status === "waiting",
      removal:
        isHost && !isLocal
          ? {
              playerName: name,
              onConfirm: () => handleKickUser(player.playerKey)
            }
          : undefined
    };
  });
  const leaderboardTitle = isRoundFinished
    ? t("Reaction results count", {count: currentGame.listUsers.length})
    : `${t("Players")} (${currentGame.listUsers.length}/${
        currentGame.settings.maxUsers
      })`;

  return (
    <div
      data-solo={isWaitingForOpponent && !session ? "" : undefined}
      className="reaction-battle-root flex min-w-0 flex-1 flex-col gap-4 h-full min-h-0 px-4 md:px-0"
    >
      <div className="flex min-w-0 flex-1 flex-col md:flex-row gap-4 md:gap-0 h-full min-h-0">
        <div className="reaction-battle-main w-full md:w-1/2 flex flex-col px-0 md:pr-6 gap-5 md:gap-7">
          <div className="reaction-battle-status-copy flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex rounded-full border border-primary-300 px-3 py-1 text-sm font-bold uppercase text-primary-500 dark:border-primary-300 dark:bg-primary-500/10 dark:text-primary-100">
                {t("Reaction Battle")}
              </span>
              <span className="reaction-battle-limit-chip">
                {t("Reaction limit n s", {
                  seconds: reactionWindowSecondsLabel
                })}
              </span>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-4">
            <div
              className={`reaction-battle-stage reaction-battle-arena w-full max-w-2xl rounded-md border-2 px-4 py-4 md:px-6 md:py-6 ${stageFrameTone} ${stageMotionClass}`}
            >
              <div className="reaction-battle-phase-track grid grid-cols-4 gap-1 md:gap-2">
                {phaseSteps.map((step, index) => (
                  <div
                    className={`reaction-battle-phase-step ${
                      index <= activeStepIndex
                        ? "reaction-battle-phase-step--active"
                        : ""
                    }`}
                    key={step.key}
                  >
                    {step.label}
                  </div>
                ))}
              </div>

              <div className="reaction-battle-cue">
                <p className="text-sm font-bold uppercase text-primary-400 dark:text-primary-200">
                  {arenaEyebrow}
                </p>
                <h2 className="text-2xl md:text-4xl font-bold leading-tight">
                  {arenaMessage}
                </h2>
                <p className="text-base leading-tight text-primary-400 dark:text-primary-200">
                  {arenaDetail}
                </p>
                {transitionError && (
                  <p
                    className="text-sm font-semibold text-rose-600 dark:text-rose-300"
                    role="alert"
                  >
                    {transitionError}
                    {failedStatus && isHost && !isRoundFinished && (
                      <button
                        className="ml-2 min-h-11 underline"
                        type="button"
                        disabled={Boolean(pendingTransition)}
                        onClick={() => {
                          setFailedStatus(null);
                          setTransitionError(null);
                        }}
                      >
                        {t("Try again")}
                      </button>
                    )}
                  </p>
                )}
                {overlayTag && (
                  <p className="inline-flex w-fit rounded-full border border-primary-300 px-3 py-1 text-xs font-bold uppercase text-primary-500 dark:border-primary-200 dark:text-primary-100">
                    {overlayTag}
                  </p>
                )}
                {isRoundFinished && subtitle && subtitle !== resultSummary && (
                  <p className="text-xs md:text-sm text-primary-400 dark:text-primary-200">
                    {subtitle}
                  </p>
                )}
                {localReactionSummary &&
                  localReactionSummary !== resultSummary &&
                  localReactionSummary !== subtitle && (
                    <p className="text-xs md:text-sm text-primary-400 dark:text-primary-200">
                      {localReactionSummary}
                    </p>
                  )}
              </div>

              <div className="reaction-battle-hit-zone">
                {actionState.secondaryAction ? (
                  <div className="reaction-battle-result-actions">
                    <Button
                      className={actionState.className}
                      disabled={actionState.disabled}
                      loading={actionState.loading}
                      onClick={actionState.onClick}
                      onPointerDown={actionState.onPointerDown}
                    >
                      <span className="reaction-battle-action-label">
                        {actionState.label}
                      </span>
                    </Button>
                    <Button
                      className={actionState.secondaryAction.className}
                      onClick={actionState.secondaryAction.onClick}
                      variant="outlined"
                    >
                      <span className="reaction-battle-action-label">
                        {actionState.secondaryAction.label}
                      </span>
                    </Button>
                  </div>
                ) : (
                  <Button
                    className={actionState.className}
                    disabled={actionState.disabled}
                    loading={actionState.loading}
                    onClick={actionState.onClick}
                    onPointerDown={actionState.onPointerDown}
                    data-reaction-input={
                      actionState.onPointerDown ? "" : undefined
                    }
                    data-confirming={phase === "confirming" ? "" : undefined}
                  >
                    <span className="reaction-battle-action-label">
                      {actionState.label}
                    </span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="reaction-battle-leaderboard w-full md:w-1/2 flex flex-col px-0 md:pl-6 min-h-0 gap-4">
          <RoomLeaderboard
            key={idGame}
            title={leaderboardTitle}
            leftLabel={t("Name")}
            rightLabel="Ms"
            rows={leaderboardRows}
          />
          <label className="flex shrink-0 cursor-pointer items-start gap-2 rounded-xl border border-primary-300 p-2 md:p-3 text-base leading-tight text-primary-600 dark:border-primary-400 dark:text-primary-100">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 cursor-pointer accent-primary-500 focus-visible:outline-2 focus-visible:outline-offset-2"
              checked={publishWin}
              disabled={!!session && !isRoundFinished}
              onChange={(event) =>
                setPublicSeat(
                  event.target.checked
                    ? {room: currentGame.key, uid: localPlayerKey}
                    : null
                )
              }
            />
            <span className="font-semibold">
              {t("Show my name and winning times in the public ranking")}
              <span className="block text-sm font-normal md:text-base">
                {t("Applies to upcoming rounds in this room.")}
              </span>
            </span>
          </label>
        </div>
      </div>
    </div>
  );
};

function getStatusPriority(status: ReactionResult["status"]) {
  if (status === "valid") return 0;
  if (status === "waiting") return 1;
  return 2;
}

function getResultStatus(
  player: StagePlayer,
  t: TFunction,
  isRoundFinished = false
) {
  const inputLabel = getReactionInputLabel(player.inputType);

  if (player.status === "false-start") {
    return inputLabel
      ? `${t("False start")} - ${inputLabel}`
      : t("False start");
  }

  if (player.status === "valid") {
    return inputLabel ? `${t("Locked in")} - ${inputLabel}` : t("Locked in");
  }

  if (isRoundFinished) {
    return t("No reaction");
  }
}

function getResultMsLabel(player: StagePlayer, t: TFunction) {
  if (player.status === "valid") {
    return String(player.reactionMs ?? 0);
  }

  if (player.status === "false-start") {
    return t("DQ");
  }

  return "--";
}

function getReactionInputLabel(inputType?: ReactionInputType) {
  if (inputType === "key") return "key";
  if (inputType === "tap") return "tap";
  if (inputType === "click") return "click";
}

function getReactionSummary(result: ReactionResult, t: TFunction) {
  if (!result.inputType) {
    return t("Your reaction was n ms", {ms: result.reactionMs ?? 0});
  }

  return t("Your reaction was n ms via input", {
    ms: result.reactionMs ?? 0,
    input: getReactionInputLabel(result.inputType)
  });
}

function isReactionKey(event: KeyboardEvent) {
  return event.code === "Space" || event.key === " " || event.key === "Enter";
}

function ownsKeyboardInput(target: EventTarget | null) {
  if (!(target instanceof Element) || target.closest("[data-reaction-input]"))
    return false;
  return Boolean(
    target.closest(
      'button, a[href], input, textarea, select, summary, [contenteditable], [role="button"], [role="menuitem"], [role="dialog"]'
    )
  );
}

export default ReactionBattle;
