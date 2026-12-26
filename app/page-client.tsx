/* eslint-disable @typescript-eslint/ban-ts-comment */
"use client";
import {getDatabase, onValue, ref} from "@firebase/database";
import {assessRoomJoin} from "@leandrolescano/click-battle-core";
import Link from "next/link";
import {useRouter, useSearchParams} from "next/navigation";
import {useEffect, useState} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {requestPassword} from "components/Alerts";
import {Button} from "components-new/Button";
import {CardGame} from "components-new/CardGame";
import {CardGameAd} from "components-new/CardGameAd";
import {CreateSection} from "components-new/CreateSection";
import {Footer} from "components-new/Footer";
import {Header} from "components-new/Header";
import {NotificationModal} from "components-new/NotificationModal";
import {NotificationType} from "components-new/NotificationModal/types";
import {WelcomeMessage} from "components-new/WelcomeMessage";
import {useAuth} from "contexts/AuthContext";
import {useGame} from "contexts/GameContext";
import {Game, HostDisconnectSignal} from "interfaces";
import {
  deleteRoomIfStillStale,
  partitionRoomSnapshots
} from "lib/game/roomCleanup";
import {
  estimateServerNow,
  useServerTimeOffset
} from "lib/game/serverTimeOffset";
import {trackEvent} from "services/analytics";

type ListedGameSnapshot = Partial<Game> & {
  hostDisconnectedAt?: number;
};

const Home = () => {
  const [listError, setListError] = useState(false);
  const [listAttempt, setListAttempt] = useState(0);
  const [listGames, setListGames] = useState<Game[] | null>(null);
  const [notificationModal, setNotificationModal] = useState<{
    show: boolean;
    type: NotificationType;
  }>({
    show: false,
    type: "fullRoom"
  });

  const router = useRouter();
  const params = useSearchParams();
  const db = getDatabase();
  const {gameUser, user} = useAuth();
  const {resetGame, setGame, setHasEnteredPassword} = useGame();
  const {offsetMs: serverTimeOffset} = useServerTimeOffset();
  const {t} = useTranslation();

  useEffect(() => {
    if (params.get("joinFailed") === "true") {
      router.replace("/");
      void Swal.fire({
        icon: "error",
        title: t("Ups! We couldn't enter the room, please try again.")
      });
    } else if (params.get("kickedOut") === "true") {
      router.replace("/");
      setNotificationModal({
        show: true,
        type: "kickedOut"
      });
    } else if (params.get("fullRoom") === "true") {
      router.replace("/");
      setNotificationModal({
        show: true,
        type: "fullRoom"
      });
    } else if (params.get("suspicionOfHack") === "true") {
      router.replace("/");
      setNotificationModal({
        show: true,
        type: "hacks"
      });
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let receivedRooms = false;
    setListError(false);
    let latestList: Record<string, ListedGameSnapshot> | null = null;
    let latestSignals: Record<
      string,
      Record<string, HostDisconnectSignal>
    > | null = null;
    let evaluationTimeout: number | null = null;
    let cleanupRetryTimeout: number | null = null;
    let cleanupInFlight = false;
    const pendingCleanupRoomKeys = new Set<string>();

    //Get rooms of games from DB
    if (gameUser?.username) {
      resetGame();
    }

    const refGames = ref(db, `games`);
    const getServerNow = () => estimateServerNow(serverTimeOffset);

    const clearEvaluationTimeout = () => {
      if (evaluationTimeout !== null) {
        window.clearTimeout(evaluationTimeout);
        evaluationTimeout = null;
      }
    };

    const clearCleanupRetryTimeout = () => {
      if (cleanupRetryTimeout !== null) {
        window.clearTimeout(cleanupRetryTimeout);
        cleanupRetryTimeout = null;
      }
    };

    const flushStaleRoomCleanup = async () => {
      if (
        !mounted ||
        cleanupInFlight ||
        pendingCleanupRoomKeys.size === 0 ||
        !user
      ) {
        return;
      }

      cleanupInFlight = true;
      clearCleanupRetryTimeout();
      const roomIds = Array.from(pendingCleanupRoomKeys).slice(0, 50);
      roomIds.forEach((roomId) => pendingCleanupRoomKeys.delete(roomId));

      try {
        let nextRoomIndex = 0;
        const failedRoomIds: string[] = [];
        const cleanupWorker = async () => {
          while (nextRoomIndex < roomIds.length) {
            const roomId = roomIds[nextRoomIndex++];
            const rawRoom = latestList?.[roomId];
            const lease =
              rawRoom?.hostLease && typeof rawRoom.hostLease === "object"
                ? (rawRoom.hostLease as {sessionId?: unknown})
                : null;
            const sessionId =
              typeof lease?.sessionId === "string" ? lease.sessionId : null;
            const disconnectedAt = sessionId
              ? (latestSignals?.[roomId]?.[sessionId]?.disconnectedAt ?? null)
              : null;

            try {
              await deleteRoomIfStillStale(db, roomId, getServerNow, {
                expectedSessionId: sessionId,
                observedDisconnectedAt: disconnectedAt
              });
            } catch (cleanupError) {
              console.error(cleanupError);
              failedRoomIds.push(roomId);
            }
          }
        };

        await Promise.all(
          Array.from({length: Math.min(6, roomIds.length)}, () =>
            cleanupWorker()
          )
        );

        if (failedRoomIds.length > 0) {
          failedRoomIds.forEach((roomId) => pendingCleanupRoomKeys.add(roomId));
          throw new Error("One or more stale rooms could not be cleaned");
        }
      } catch (cleanupError) {
        console.error(cleanupError);
        if (mounted) {
          cleanupRetryTimeout = window.setTimeout(() => {
            cleanupRetryTimeout = null;
            void flushStaleRoomCleanup();
          }, 30_000);
        }
      } finally {
        cleanupInFlight = false;

        if (
          mounted &&
          cleanupRetryTimeout === null &&
          pendingCleanupRoomKeys.size > 0
        ) {
          void flushStaleRoomCleanup();
        }
      }
    };

    const evaluateList = (
      list: Record<string, ListedGameSnapshot> | null,
      disconnectSignals: Record<
        string,
        Record<string, HostDisconnectSignal>
      > | null = latestSignals
    ) => {
      latestList = list;
      latestSignals = disconnectSignals;
      clearEvaluationTimeout();

      if (!list) {
        setListGames([]);
        return;
      }

      if (!mounted) {
        return;
      }

      const now = getServerNow();
      const {nextEvaluationAt, staleRoomKeys, visibleEntries} =
        partitionRoomSnapshots(list, disconnectSignals, now);
      const games = visibleEntries
        .map(([key, rawGame]) => {
          if (!gameUser?.username) {
            return null;
          }

          const parsed = assessRoomJoin(
            {
              key,
              ...rawGame
            },
            {
              snapshotKey: key
            }
          );

          if (!parsed) {
            return null;
          }

          return {
            ...parsed.game,
            key,
            listUsers: parsed.listUsers
          } as Game;
        })
        .filter(Boolean) as Game[];

      setListGames(games);
      staleRoomKeys.forEach((roomKey) => pendingCleanupRoomKeys.add(roomKey));
      void flushStaleRoomCleanup();

      if (nextEvaluationAt !== null) {
        evaluationTimeout = window.setTimeout(
          () => {
            evaluateList(latestList, latestSignals);
          },
          Math.max(0, nextEvaluationAt - getServerNow())
        );
      }
    };

    const failList = () => {
      if (!mounted) return;
      mounted = false;
      clearEvaluationTimeout();
      clearCleanupRetryTimeout();
      setListGames(null);
      setListError(true);
    };
    const unsubscribeRooms = onValue(
      refGames,
      (snapshot) => {
        if (!mounted) return;
        receivedRooms = true;
        evaluateList(snapshot.val(), latestSignals);
      },
      failList
    );
    const unsubscribeSignals = onValue(
      ref(db, "roomHostDisconnects"),
      (snapshot) => {
        if (!mounted) return;
        latestSignals = snapshot.val();
        if (receivedRooms) evaluateList(latestList, latestSignals);
      },
      failList
    );

    return () => {
      mounted = false;
      clearEvaluationTimeout();
      clearCleanupRetryTimeout();
      unsubscribeRooms();
      unsubscribeSignals();
    };
  }, [db, gameUser?.username, serverTimeOffset, user, listAttempt]);

  //Function for enter room
  const handleEnterGame = (game: Game) => {
    try {
      const parsedGame = assessRoomJoin(game, {
        snapshotKey: game.key,
        localUID: user?.uid,
        hasPasswordAccess: false
      });

      if (!parsedGame) {
        throw new Error("Invalid room snapshot");
      }

      const appGame = {
        ...parsedGame.game,
        listUsers: parsedGame.listUsers
      } as unknown as Game;

      if (parsedGame.kickedOut) {
        router.push("/?kickedOut=true");
        return;
      }

      if (parsedGame.isRoomFull) {
        Swal.fire({
          icon: "warning",
          title: t("Room is full"),
          toast: true,
          showConfirmButton: false,
          position: "bottom-end",
          timer: 3000
        });
        return;
      }

      if (parsedGame.requiresPassword && game.settings.password) {
        requestPassword(game.settings.password, t).then((val) => {
          if (!val.isConfirmed) {
            return;
          }

          const unlockedGame = assessRoomJoin(game, {
            snapshotKey: game.key,
            localUID: user?.uid,
            hasPasswordAccess: true
          });

          if (!unlockedGame) {
            return;
          }

          if (unlockedGame.isRoomFull) {
            router.push("/?fullRoom=true");
            return;
          }

          setHasEnteredPassword(true);
          configRoomToEnter({
            ...unlockedGame.game,
            listUsers: unlockedGame.listUsers
          } as unknown as Game);
        });
        return;
      }

      configRoomToEnter(appGame);
    } catch (error) {
      console.error(error);
      Swal.fire({
        icon: "error",
        title: t("Ups! We couldn't enter the room, please try again."),
        timer: 3000,
        timerProgressBar: true,
        heightAuto: false
      });
    }
  };

  // enter_room measures lobby intent. The room listener confirms the join.
  const configRoomToEnter = (game: Game) => {
    if (game.key && game.ownerUser && gameUser) {
      setGame(game);
      if (user?.uid) {
        if (game.ownerUser.key === user.uid) {
          router.push(`/game/${game.key}`);
          return;
        }
        trackEvent("enter_room", {
          action: "enter_room",
          gameMode: game.gameMode ?? "classic-speed",
          withCustomName: !!game.roomName,
          withPassword: !!game.settings.password,
          maxUsers: game.settings.maxUsers,
          isRegistered: !user.isAnonymous
        });
        router.push(`/game/${game.key}`);
      } else {
        console.error("Error loading user to game");
      }
    }
  };

  return (
    <main>
      <div className="text-primary-200 min-h-dvh flex flex-col gap-4 md:gap-0">
        <Header />
        <div className="flex flex-col lg:flex-row-reverse w-full gap-4 flex-1">
          <div className="order-1 flex min-w-0 flex-col lg:order-none lg:w-1/3">
            <CreateSection />
          </div>
          <div className="contents lg:relative lg:flex lg:min-w-[560px] lg:flex-col lg:items-start lg:pl-1 lg:w-2/3">
            <div className="order-0 lg:mb-10">
              <WelcomeMessage />
            </div>
            <section className="order-2 mt-3 flex min-h-0 w-full flex-col gap-2 lg:order-none lg:mt-0 md:gap-3">
              <h2 className="pl-1 text-base font-bold text-primary-600 dark:text-primary-100 md:pl-0 md:text-4xl">
                {t("Available rooms")}
              </h2>
              {gameUser?.username &&
                listGames === null &&
                (listError ? (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center gap-3 text-primary-600 dark:text-primary-100 text-lg"
                  >
                    <span>{t("Couldn’t load rooms.")}</span>
                    <Button
                      onClick={() => setListAttempt((prev) => prev + 1)}
                      className="px-4 py-2"
                    >
                      {t("Try again")}
                    </Button>
                  </div>
                ) : (
                  <p
                    role="status"
                    className="text-primary-600 dark:text-primary-100 text-lg"
                  >
                    {t("Loading rooms…")}
                  </p>
                ))}
              {gameUser?.username && listGames?.length === 0 && (
                <p
                  role="status"
                  className="pl-1 text-sm text-primary-500 dark:text-primary-200 md:pl-0 md:text-lg"
                >
                  {t("There are no open rooms right now.")}{" "}
                  <Link
                    href="/click-speed-test"
                    className="font-bold underline underline-offset-4"
                    prefetch={false}
                    onClick={() =>
                      trackEvent("solo_test_open", {
                        entry_point: "empty_room_list"
                      })
                    }
                  >
                    {t("Try the Click Speed Test")}
                  </Link>
                </p>
              )}
              <div className="games-container grid w-full grid-cols-[repeat(auto-fill,minmax(180px,180px))] justify-start gap-3 p-1.5 md:w-fit md:grid-cols-2 md:gap-6 md:p-2">
                {listGames?.map((game, i) => (
                  <CardGame
                    key={game.key}
                    game={game}
                    roomNumber={i}
                    handleEnterGame={() => handleEnterGame(game)}
                  />
                ))}
                {gameUser?.username && <CardGameAd />}
              </div>
            </section>
          </div>
        </div>
        <Footer />
      </div>
      <NotificationModal
        show={notificationModal.show}
        onClose={() =>
          setNotificationModal({...notificationModal, show: false})
        }
        type={notificationModal.type}
      />
    </main>
  );
};

export default Home;
