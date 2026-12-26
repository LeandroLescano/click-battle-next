import {
  DataSnapshot,
  getDatabase,
  onDisconnect,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  Unsubscribe
} from "@firebase/database";
import {Timestamp} from "firebase/firestore";
import {useParams, useRouter, useSearchParams} from "next/navigation";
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
import {
  bootstrapLegacyHostLease,
  clearHostDisconnectSignal,
  getHostDisconnectSignalPath,
  HOST_LEASE_HEARTBEAT_MS,
  replaceHostLeaseSession,
  renewHostLease
} from "lib/game/hostLease";
import {assessRoomLifecycle} from "lib/game/hostPresence";
import {getHostSession} from "lib/game/hostSession";
import {readInvitationPassword} from "lib/game/invitation";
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

export const useRoomGame = (): UseRoomGameReturn => {
  const router = useRouter();
  const query = useSearchParams();
  const {gameID} = useParams<{gameID: string}>();
  const db = getDatabase();
  const {gameUser, user: gUser, isAuthenticated} = useAuth();
  const {
    game: currentGame,
    localUser,
    isHost,
    setGame,
    setLocalUser,
    setIsHost,
    resetContext,
    setHasEnteredPassword,
    hasEnteredPassword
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
  const hostHeartbeatIntervalRef = useRef<number | null>(null);
  const staleHostRemovalTimeoutRef = useRef<number | null>(null);
  const serverTimeOffsetRef = useRef(0);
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

  const stopHostHeartbeat = useCallback(() => {
    if (hostHeartbeatIntervalRef.current !== null) {
      window.clearInterval(hostHeartbeatIntervalRef.current);
      hostHeartbeatIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !gUser?.uid || !currentGame.key) {
      return;
    }

    const userPath = `games/${currentGame.key}/listUsers/${gUser.uid}`;

    if (gUser.uid === currentGame.ownerUser.key) {
      const sessionId = getHostSession(currentGame.key, gUser.uid);
      const signalRef = ref(
        db,
        getHostDisconnectSignalPath(currentGame.key, sessionId)
      );
      const disconnect = onDisconnect(signalRef);

      clearHostDisconnectSignal(db, currentGame.key, sessionId).catch(
        console.error
      );

      disconnect
        .cancel()
        .then(() =>
          disconnect.set({
            disconnectedAt: serverTimestamp()
          })
        )
        .catch(console.error);

      return () => {
        disconnect.cancel().catch(console.error);
      };
    }

    onDisconnect(ref(db, userPath)).remove().catch(console.error);

    return () => {
      remove(ref(db, userPath)).catch(console.error);
    };
  }, [
    currentGame.key,
    currentGame.ownerUser.key,
    db,
    gUser?.uid,
    isAuthenticated
  ]);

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
        Math.max(0, cleanupAt - getServerNow())
      );
    };

    const syncHostLeaseOwnership = async (
      rawRoom: RawRoomSnapshot,
      parsedIsHost: boolean
    ) => {
      if (!parsedIsHost || !gUser?.uid || !rawRoom) {
        stopHostHeartbeat();
        return;
      }

      const sessionId = getHostSession(gameID, gUser.uid);
      const rawLease =
        rawRoom.hostLease && typeof rawRoom.hostLease === "object"
          ? (rawRoom.hostLease as {
              ownerId?: unknown;
              sessionId?: unknown;
            })
          : null;

      if (!rawLease) {
        bootstrapLegacyHostLease(db, gameID, gUser.uid, sessionId).catch(
          console.error
        );
        stopHostHeartbeat();
        return;
      }

      if (rawLease.ownerId !== gUser.uid) {
        stopHostHeartbeat();
        return;
      }

      if (rawLease.sessionId !== sessionId) {
        const previousSessionId =
          typeof rawLease.sessionId === "string" ? rawLease.sessionId : null;
        const replacement = await replaceHostLeaseSession(
          db,
          gameID,
          gUser.uid,
          sessionId
        ).catch((error) => {
          console.error(error);
          return null;
        });

        if (cancelled) return;
        if (!replacement?.committed) {
          stopHostHeartbeat();
          return;
        }

        if (previousSessionId) {
          await clearHostDisconnectSignal(db, gameID, previousSessionId).catch(
            console.error
          );
        }

        await clearHostDisconnectSignal(db, gameID, sessionId).catch(
          console.error
        );
        if (!cancelled) stopHostHeartbeat();
        return;
      }

      await clearHostDisconnectSignal(db, gameID, sessionId).catch(
        console.error
      );

      if (cancelled || hostHeartbeatIntervalRef.current !== null) {
        return;
      }

      hostHeartbeatIntervalRef.current = window.setInterval(() => {
        renewHostLease(db, gameID, gUser.uid, sessionId)
          .then((result) => {
            if (cancelled) return;
            if (!result.committed) {
              stopHostHeartbeat();
              return;
            }

            clearHostDisconnectSignal(db, gameID, sessionId).catch(
              console.error
            );
          })
          .catch((renewError) => {
            if (cancelled) return;
            console.error(renewError);
            stopHostHeartbeat();
          });
      }, HOST_LEASE_HEARTBEAT_MS);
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
          dismissPasswordPrompt();
          stopHostHeartbeat();
          router.replace("/");
          return;
        }

        const {parsed} = processSnapshot(raw, gameID, gUser?.uid);

        if (!parsed) {
          stopHostHeartbeat();
          router.replace("/");
          return;
        }

        const {
          game,
          listUsers,
          localUser: dbLocalUser,
          isHost: parsedIsHost
        } = parsed;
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
        syncHostLeaseOwnership(raw, parsedIsHost).catch(console.error);

        if (!parsedIsHost && lifecycle.mayDelete) {
          stopHostHeartbeat();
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
          if (dbLocalUser) setLocalUser(dbLocalUser);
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
            hasEnteredPassword || false,
            flagEnter.current,
            readInvitationPassword(query, window.location.hash, getServerNow())
          );

          if (parsedIsHost && query.get("via") === "qr")
            router.replace("/game/" + gameID);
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
                setHasEnteredPassword(true);
                router.replace(`/game/${gameID}`);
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
              router.replace(`/game/${gameID}`);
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
      stopHostHeartbeat();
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
      stopHostHeartbeat();
      breadcrumb("lifecycle", "unsubscribe_onValue");
      unsubscribeRoom?.();
      unsubscribeSignals?.();
    };
  }, [
    db,
    gameID,
    gUser?.uid,
    hasEnteredPassword,
    isAuthenticated,
    query,
    router,
    setGame,
    setHasEnteredPassword,
    setIsHost,
    setLocalUser,
    setNewUser,
    stopHostHeartbeat,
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

  const handleUserPasswordSubmit = async (password: string) => {
    if (currentGame?.settings.password === password) {
      setHasEnteredPassword(true);
    }
  };

  const handleBackNavigation = useCallback(() => {
    const gameKey = latestGameRef.current.key || currentGame.key;

    if (!gameKey) {
      router.push("/");
      return;
    }

    const localIsHost = Boolean(
      gUser?.uid && gUser.uid === latestGameRef.current.ownerUser.key
    );
    const roomPath = localIsHost
      ? `games/${gameKey}`
      : gUser?.uid
        ? `games/${gameKey}/listUsers/${gUser.uid}`
        : null;

    if (!roomPath) {
      router.push("/");
      return;
    }

    const shouldSaveRoomStats =
      localIsHost &&
      roomStats.current &&
      (Date.now() - roomStats.current.created.getTime() > 30 * 1000 ||
        roomStats.current.gamesPlayed.length > 0);

    if (shouldSaveRoomStats) {
      void addRoomStats({
        ...roomStats.current,
        closedReason: "host-left",
        id: gameKey,
        removed: new Date()
      }).catch(console.error);
    }

    const roomRef = ref(db, roomPath);
    const removeRoom = localIsHost
      ? (() => {
          const ownerId = gUser?.uid;
          const sessionId =
            ownerId && gameKey ? getHostSession(gameKey, ownerId) : null;

          stopHostHeartbeat();

          return onDisconnect(roomRef)
            .cancel()
            .then(async () => {
              if (sessionId) {
                await clearHostDisconnectSignal(db, gameKey, sessionId).catch(
                  console.error
                );
              }

              await remove(roomRef);
            });
        })()
      : remove(roomRef);

    removeRoom.catch(console.error).finally(() => {
      router.push("/");
    });
  }, [currentGame.key, db, gUser?.uid, router, stopHostHeartbeat]);

  const handleInvite = () => {
    handleInviteUtil(isMobileDevice, t, currentGame?.settings.password);
  };

  return {
    currentGame,
    localUser,
    isHost,
    roomStats,
    serverTimeOffset,
    isRoomFull: currentGame.listUsers.length >= currentGame.settings.maxUsers,
    kickedOut: false,
    needsPassword: !!currentGame.settings.password && !hasEnteredPassword,
    newUserJoined: false,
    hasEnteredPassword: hasEnteredPassword || false,
    handleUserPasswordSubmit,
    handleBackNavigation,
    handleInvite,
    error
  };
};
