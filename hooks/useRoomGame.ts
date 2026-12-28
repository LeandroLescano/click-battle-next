import {
  DataSnapshot,
  getDatabase,
  onValue,
  ref,
  set,
  Unsubscribe
} from "@firebase/database";
import {Timestamp} from "firebase/firestore";
import {useRouter, useSearchParams} from "next/navigation";
import {useCallback, useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {requestPassword} from "components/Alerts";
import {useAuth} from "contexts/AuthContext";
import {useGame} from "contexts/GameContext";
import {useIsMobileDevice} from "hooks/mobileDevice";
import {useNewPlayerAlert} from "hooks/newPlayerAlert";
import {Game} from "interfaces";
import {UseRoomGameReturn} from "interfaces/RoomGame";
import {RoomStats} from "interfaces/RoomStats";
import {roomWait, waitParameters} from "lib/analytics/roomWait";
import {DEFAULT_GAME_MODE} from "lib/game/gameModes";
import {assessRoomLifecycle} from "lib/game/hostPresence";
import {readInvitationPassword} from "lib/game/invitation";
import {watchRoomPresence} from "lib/game/roomPresence";
import {
  estimateServerNow,
  useServerTimeOffset
} from "lib/game/serverTimeOffset";
import {breadcrumb, metricCounter, withSpan} from "observability/sentry";
import {trackEvent} from "services/analytics";
import {addRoomStats} from "services/rooms";
import {handleInvite as handleInviteUtil} from "utils/invite";

import {applyState} from "../lib/game/applyState";
import {determineJoinAction} from "../lib/game/joinFlow";
import {reportApplyStateTime} from "../lib/game/metrics";
import {processSnapshot} from "../lib/game/processSnapshot";

type RawRoomSnapshot = Record<string, unknown> | null;
type DisconnectSignalMap = Record<string, {disconnectedAt?: number}> | null;

const getCurrentLeaseSessionId = (rawRoom: RawRoomSnapshot) => {
  if (!rawRoom?.hostLease || typeof rawRoom.hostLease !== "object") {
    return null;
  }

  const candidate = rawRoom.hostLease as {sessionId?: unknown};

  return typeof candidate.sessionId === "string" ? candidate.sessionId : null;
};

export const useRoomGame = (gameID: string): UseRoomGameReturn => {
  const router = useRouter();
  const query = useSearchParams();
  const db = getDatabase();
  const {gameUser, user: gUser, isAuthenticated} = useAuth();
  const {
    game: currentGame,
    localUser,
    isHost,
    setGame,
    setLocalUser,
    setIsHost,
    resetContext
  } = useGame();
  const joiningRoomRef = useRef<string | null>(null);

  const latestGameRef = useRef(currentGame);
  const roomStats = useRef<RoomStats>({
    name: "",
    gamesPlayed: [],
    maxUsersConnected: 1,
    owner: "",
    created: new Date(),
    removed: new Date(),
    withPassword: false
  });
  const flagEnter = useRef(false);
  const readyRoomRef = useRef<string | null>(null);
  const presence = useRef<ReturnType<typeof watchRoomPresence> | null>(null);
  const staleHostRemovalTimeoutRef = useRef<number | null>(null);
  const serverTimeOffsetRef = useRef(0);
  const exitPending = useRef(false);
  const [exitStatus, setExitStatus] = useState<"leaving" | "retry" | null>(
    null
  );
  const [error, setError] = useState<Error | null>(null);

  const {setNewUser} = useNewPlayerAlert(currentGame.listUsers, localUser);
  const isMobileDevice = useIsMobileDevice();
  const {offsetMs: serverTimeOffset, isReady: isServerTimeReady} =
    useServerTimeOffset();
  const {t} = useTranslation();

  useEffect(() => {
    // A numeric zero is a valid server offset, but it must not be used until
    // the listener has delivered an actual offset snapshot.
    if (isServerTimeReady) {
      serverTimeOffsetRef.current = serverTimeOffset;
    }
  }, [isServerTimeReady, serverTimeOffset]);

  useEffect(() => {
    latestGameRef.current = currentGame;
  }, [currentGame]);

  useEffect(() => {
    if (!gUser?.uid || !isAuthenticated || !gameID) return;
    const active = watchRoomPresence(db, gameID, gUser.uid, (path) =>
      router.replace(path)
    );
    presence.current = active;
    exitPending.current = false;
    setExitStatus(null);
    return () => {
      presence.current = null;
      active.stop();
    };
  }, [db, gameID, gUser?.uid, isAuthenticated, router]);

  // A query change (e.g. scrubbing the invitation from the address bar)
  // can resubscribe to the same room. Resetting the game on every resubscribe
  // clears its key, which makes the presence cleanup remove the new player.
  useEffect(() => {
    return () => {
      flagEnter.current = false;
      joiningRoomRef.current = null;
      resetContext();
    };
  }, [gameID, resetContext]);

  useEffect(() => {
    if (!isAuthenticated || !gameID) return;

    let cancelled = false;
    setError(null);
    let latestRoomRaw: RawRoomSnapshot = null;
    let latestSignalRaw: DisconnectSignalMap = null;
    let unsubscribeRoom: Unsubscribe | undefined;
    let unsubscribeSignals: Unsubscribe | undefined;
    // The room and disconnect listeners both deliver initial snapshots.
    // Subsequent lease updates must also leave a guest's input intact.
    let prompt: {password: string; element: HTMLElement | null} | undefined;
    const dismissPasswordPrompt = () => {
      const previous = prompt;
      prompt = undefined;
      if (previous?.element && Swal.getPopup() === previous.element)
        Swal.close();
    };

    const getServerNow = () => estimateServerNow(serverTimeOffsetRef.current);

    const clearStaleHostRemoval = () => {
      if (staleHostRemovalTimeoutRef.current !== null) {
        window.clearTimeout(staleHostRemovalTimeoutRef.current);
        staleHostRemovalTimeoutRef.current = null;
      }
    };

    const scheduleLifecycleReevaluation = (cleanupAt: number | null) => {
      clearStaleHostRemoval();

      if (cleanupAt === null) {
        return;
      }

      staleHostRemovalTimeoutRef.current = window.setTimeout(
        () => {
          safelyApply(latestRoomRaw, latestSignalRaw);
        },
        Math.min(2_147_483_647, Math.max(1, cleanupAt - getServerNow()))
      );
    };

    const applyRoomSnapshot = (
      raw: RawRoomSnapshot,
      signalMap: DisconnectSignalMap
    ) => {
      if (cancelled) return;
      latestRoomRaw = raw;
      latestSignalRaw = signalMap;

      withSpan("onValue_snapshot", () => {
        if (!raw) {
          // A local exit receives the removal before the write resolves.
          // Its caller owns the redirect and the reason shown in the lobby.
          if (exitPending.current) return;
          dismissPasswordPrompt();
          presence.current?.stop();
          router.replace("/");
          return;
        }

        const {parsed} = processSnapshot(raw, gameID, gUser?.uid);

        if (!parsed) {
          presence.current?.stop();
          router.replace("/");
          return;
        }

        const {
          game,
          listUsers,
          localUser: dbLocalUser,
          isHost: parsedIsHost
        } = parsed;
        // Don't try to rejoin a seat we just removed.
        if (exitPending.current && !dbLocalUser) return;
        const currentLeaseSessionId = getCurrentLeaseSessionId(raw);
        const lifecycle = assessRoomLifecycle(
          {
            ...raw,
            hostDisconnectSignal: currentLeaseSessionId
              ? (signalMap?.[currentLeaseSessionId] ?? null)
              : null
          },
          getServerNow()
        );

        scheduleLifecycleReevaluation(lifecycle.cleanupAt);
        if (
          !presence.current?.update(
            game as Game,
            dbLocalUser,
            Boolean(
              currentLeaseSessionId && signalMap?.[currentLeaseSessionId]
            ),
            () => safelyApply(latestRoomRaw, latestSignalRaw)
          )
        )
          return;

        if (!parsedIsHost && lifecycle.mayDelete) {
          presence.current?.stop();
          router.replace("/");
          return;
        }

        const startApply = performance.now();
        try {
          const {shouldRedirect, newUserJoined} = applyState(
            parsed,
            latestGameRef.current.listUsers.length,
            roomStats.current,
            gameID
          );

          if (shouldRedirect) {
            router.push(shouldRedirect);
            return;
          }

          const nextGame = game as Game;

          setGame({
            ...nextGame,
            listUsers,
            reactionCurrentRoundId: nextGame.reactionCurrentRoundId ?? null,
            reactionRounds: nextGame.reactionRounds ?? {}
          });
          if (dbLocalUser) {
            flagEnter.current = true;
            setLocalUser(dbLocalUser);
          }
          setIsHost(parsedIsHost);
          if (newUserJoined) setNewUser(true);
          if (
            parsedIsHost &&
            listUsers.length >= 2 &&
            readyRoomRef.current !== gameID
          ) {
            readyRoomRef.current = gameID;
            const {send, firstRivalMs} = roomWait.ready(gameID);
            if (firstRivalMs !== undefined)
              roomStats.current.firstRivalMs = firstRivalMs;
            if (send)
              trackEvent("room_ready", {
                ...waitParameters(firstRivalMs),
                gameMode: nextGame.gameMode ?? DEFAULT_GAME_MODE,
                users: listUsers.length
              });
          }

          const action = determineJoinAction(
            parsed,
            flagEnter.current,
            readInvitationPassword(query, window.location.hash, getServerNow())
          );

          if (parsedIsHost && query.get("via") === "qr")
            router.replace("/game/" + encodeURIComponent(gameID));
          if (!action.showPasswordPrompt) dismissPasswordPrompt();
          if (action.redirect) {
            router.push(action.redirect);
            return;
          }

          if (action.showPasswordPrompt) {
            const password = game.settings.password;
            if (!password || prompt?.password === password) return;
            dismissPasswordPrompt();
            const result = requestPassword(password, t);
            const current = {password, element: Swal.getPopup()};
            prompt = current;
            void result.then((val) => {
              // Ignore a prompt replaced by a new password or a different room.
              if (prompt !== current) return;
              prompt = undefined;
              if (val.isConfirmed) {
                flagEnter.current = true;
                router.replace(`/game/${encodeURIComponent(gameID)}`);
                metricCounter("room_join_attempts", undefined, {
                  is_host: "0"
                });
                addNewUserToDB(game);
              } else {
                router.push("/");
              }
            });
          } else if (action.addUser) {
            flagEnter.current = true;

            if (action.metricEvent) {
              metricCounter(
                action.metricEvent.name,
                undefined,
                action.metricEvent.tags
              );
            }

            if (
              query.has("pwd") ||
              query.has("invite") ||
              query.get("via") === "qr" ||
              window.location.hash.startsWith("#pwd=")
            ) {
              router.replace(`/game/${encodeURIComponent(gameID)}`);
            }
            addNewUserToDB(game);
          }
        } catch (err) {
          breadcrumb("error", "snapshot_processing_error");

          throw err;
        } finally {
          reportApplyStateTime(
            performance.now() - startApply,
            parsedIsHost,
            game.gameMode ?? DEFAULT_GAME_MODE
          );
        }
      });
    };

    const failRoom = (reason: unknown) => {
      if (cancelled) return;
      cancelled = true;
      clearStaleHostRemoval();
      dismissPasswordPrompt();
      presence.current?.stop();
      setError(
        reason instanceof Error ? reason : new Error("Room unavailable")
      );
    };
    const safelyApply = (
      raw: RawRoomSnapshot,
      signals: DisconnectSignalMap
    ) => {
      try {
        applyRoomSnapshot(raw, signals);
      } catch (reason) {
        failRoom(reason);
      }
    };
    try {
      unsubscribeRoom = onValue(
        ref(db, `games/${gameID}/`),
        (snapshot) => {
          safelyApply(snapshot.val() as RawRoomSnapshot, latestSignalRaw);
        },
        failRoom
      );
      unsubscribeSignals = onValue(
        ref(db, `roomHostDisconnects/${gameID}`),
        (snapshot: DataSnapshot) => {
          latestSignalRaw = snapshot.val() as DisconnectSignalMap;
          if (latestRoomRaw) safelyApply(latestRoomRaw, latestSignalRaw);
        },
        failRoom
      );
    } catch (err) {
      failRoom(err);
    }

    return () => {
      cancelled = true;
      clearStaleHostRemoval();
      dismissPasswordPrompt();
      breadcrumb("lifecycle", "unsubscribe_onValue");
      unsubscribeRoom?.();
      unsubscribeSignals?.();
    };
  }, [
    db,
    gameID,
    gUser?.uid,
    isAuthenticated,
    query,
    router,
    setGame,
    setIsHost,
    setLocalUser,
    setNewUser,
    t
  ]);

  const addNewUserToDB = (game: Game) => {
    if (gUser?.uid) {
      if (game.listUsers.some((player) => player.key === gUser.uid)) {
        joiningRoomRef.current = null;
        return;
      }

      const joinKey = `${game.key}:${gUser.uid}`;
      if (joiningRoomRef.current === joinKey) {
        return;
      }

      joiningRoomRef.current = joinKey;
      const viaQr = query.get("via") === "qr";
      const viaInvite = viaQr || query.has("invite");
      const refUser = ref(db, `games/${game.key}/listUsers/${gUser.uid}`);
      void set(refUser, {
        clicks: 0,
        rol: "visitor",
        username: gameUser?.username,
        enterDate: Timestamp.now()
      })
        .then(() => {
          trackEvent("room_joined", {
            viaInvite,
            ...(viaQr ? {method: "qr"} : {}),
            gameMode: game.gameMode ?? DEFAULT_GAME_MODE,
            withPassword: Boolean(game.settings.password)
          });
        })
        .catch(() => {
          flagEnter.current = false;
          router.replace("/?joinFailed=true");
        })
        .finally(() => {
          joiningRoomRef.current = null;
        });
    } else if (query.get("invite")) {
      if (Date.now() > Number(query.get("invite"))) {
        router.push("/");
      }
    } else {
      router.push("/");
    }
  };

  const leaveRoom = useCallback(
    async (rapid: boolean) => {
      if (exitPending.current) return;
      const active = presence.current;
      if (!active || !gameID || latestGameRef.current.key !== gameID) {
        router.replace("/");
        return;
      }

      exitPending.current = true;
      setExitStatus("leaving");
      const stats = roomStats.current;
      try {
        const closed = await active.exitRoom();
        // Firebase has already delivered the removal snapshot by the time the
        // promise resolves. Save the captured room even if the view has unmounted.
        if (closed && stats.id === gameID)
          void addRoomStats({
            ...stats,
            closedReason: "host-left",
            removed: new Date()
          }).catch(console.error);
        if (presence.current === active)
          router.replace(rapid ? "/?suspicionOfHack=true" : "/");
      } catch {
        if (presence.current !== active) return;
        exitPending.current = false;
        setExitStatus(rapid ? "retry" : null);
        if (!rapid)
          void Swal.fire({
            icon: "error",
            text: t("Couldn’t leave the room. Try again.")
          });
      }
    },
    [gameID, router, t]
  );

  const handleInvite = () => {
    handleInviteUtil(isMobileDevice, t, currentGame?.settings.password);
  };

  return {
    currentGame,
    localUser,
    isHost,
    roomStats,
    serverTimeOffset,
    leaving: exitStatus !== null,
    rapidExitFailed: exitStatus === "retry",
    handleRapidExit: () => leaveRoom(true),
    handleBackNavigation: () => leaveRoom(false),
    handleInvite,
    error
  };
};
