/* eslint-disable @typescript-eslint/ban-ts-comment */
"use client";
import {getDatabase, onValue, ref} from "@firebase/database";
import Link from "next/link";
import {useRouter, useSearchParams} from "next/navigation";
import {useEffect, useState} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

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
import {useOpenRoom} from "hooks/useOpenRoom";
import {Game} from "interfaces";
import {lobbySignals} from "lib/game/lobbySignals";
import {readRealtimeRoom} from "lib/game/readRealtimeRoom";
import {
  assessListedRoom,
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

type LobbyRoom = {game: Game; full: boolean};

const Home = () => {
  const [listError, setListError] = useState(false);
  const [listAttempt, setListAttempt] = useState(0);
  const [listGames, setListGames] = useState<LobbyRoom[] | null>(null);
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
  const {resetGame} = useGame();
  const handleEnterGame = useOpenRoom();
  const {offsetMs: serverTimeOffset, isReady: clockReady} =
    useServerTimeOffset();
  const {t} = useTranslation();

  useEffect(() => {
    if (params.get("joinFailed") === "true") {
      router.replace("/");
      void Swal.fire({
        icon: "error",
        title: t("Ups! We couldn't enter the room, please try again.")
      });
    } else if (params.get("otherTab") === "true") {
      router.replace("/");
      setNotificationModal({show: true, type: "otherTab"});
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
    setListError(false);
    let latestList: Record<string, ListedGameSnapshot> | null = null;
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
        !clockReady ||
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
          while (mounted && nextRoomIndex < roomIds.length) {
            const roomId = roomIds[nextRoomIndex++];
            const rawRoom = latestList?.[roomId];
            if (!rawRoom || !signals.ready(roomId)) continue;
            const current = assessListedRoom(
              rawRoom,
              signals.values[roomId],
              getServerNow()
            );
            if (!current.mayDelete) continue;

            try {
              await deleteRoomIfStillStale(db, roomId, getServerNow, {
                expectedSessionId: current.expectedSessionId,
                observedDisconnectedAt: current.observedDisconnectedAt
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

    const evaluateList = () => {
      if (!mounted) return;
      clearEvaluationTimeout();
      pendingCleanupRoomKeys.clear();
      const list = latestList;
      if (!list) {
        setListGames([]);
        return;
      }

      const now = clockReady ? getServerNow() : NaN;
      const {nextEvaluationAt, staleRoomKeys, visibleEntries} =
        partitionRoomSnapshots(list, signals.values, now);
      const games: LobbyRoom[] = [];
      if (gameUser?.username) {
        for (const [key, rawGame] of visibleEntries) {
          const parsed = readRealtimeRoom(rawGame, key, user?.uid);
          if (!parsed) continue;
          games.push({
            game: {...parsed.game, key, listUsers: parsed.listUsers} as Game,
            full: parsed.isRoomFull
          });
        }
      }
      setListGames(games);
      for (const roomKey of staleRoomKeys) {
        // A newer disconnect can extend grace beyond the lease deadline.
        // Never mark the room closed before its first signal is known.
        if (signals.ready(roomKey)) pendingCleanupRoomKeys.add(roomKey);
      }
      void flushStaleRoomCleanup();

      if (nextEvaluationAt !== null) {
        evaluationTimeout = window.setTimeout(
          () => {
            evaluateList();
          },
          Math.min(
            2_147_483_647,
            Math.max(1, nextEvaluationAt - getServerNow())
          )
        );
      }
    };

    const failList = () => {
      if (!mounted) return;
      mounted = false;
      clearEvaluationTimeout();
      clearCleanupRetryTimeout();
      signals.close();
      setListGames(null);
      setListError(true);
    };
    const signals = lobbySignals(
      (room, session, receive, fail) =>
        onValue(
          ref(db, "roomHostDisconnects/" + room + "/" + session),
          (snapshot) => receive(snapshot.val()),
          fail
        ),
      evaluateList,
      failList
    );
    const unsubscribeRooms = onValue(
      refGames,
      (snapshot) => {
        if (!mounted) return;
        latestList = snapshot.val();
        signals.sync(latestList);
        evaluateList();
      },
      failList
    );

    return () => {
      mounted = false;
      clearEvaluationTimeout();
      clearCleanupRetryTimeout();
      unsubscribeRooms();
      signals.close();
    };
  }, [db, gameUser?.username, serverTimeOffset, clockReady, user, listAttempt]);

  return (
    <main>
      <div className="text-primary-200 min-h-dvh flex flex-col gap-2 md:gap-0">
        <Header />
        <div className="flex flex-col lg:flex-row-reverse w-full gap-2 md:gap-4 lg:gap-8 flex-1">
          <div className="order-1 flex min-w-0 flex-col lg:order-none lg:flex-1">
            <CreateSection />
          </div>
          <div className="contents lg:relative lg:flex lg:min-w-[560px] lg:flex-col lg:items-start lg:pl-1 lg:w-[54%]">
            <div className="order-0 flex min-h-11 items-center justify-between gap-2 lg:block lg:mb-10">
              <WelcomeMessage />
              {Boolean(listGames?.length) && (
                <a
                  href="#available-rooms"
                  className="flex min-h-11 max-w-[48%] shrink-0 items-center justify-center gap-2 rounded-md border border-primary-300 px-2 text-center text-base font-bold leading-tight text-primary-600 dark:text-primary-100 lg:hidden"
                >
                  {t("Available rooms")}
                  <span
                    aria-hidden="true"
                    className="mb-1 size-2 shrink-0 rotate-45 border-b-2 border-r-2 border-current"
                  />
                </a>
              )}
            </div>
            <section className="order-2 mt-3 flex min-h-0 w-full flex-col gap-2 lg:order-none lg:mt-0 md:gap-3">
              <h2
                id="available-rooms"
                tabIndex={-1}
                className="scroll-mt-4 pl-1 text-xl font-bold text-primary-600 dark:text-primary-100 md:pl-0 md:text-4xl"
              >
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
                  className="pl-1 text-base text-primary-500 dark:text-primary-200 md:pl-0 md:text-lg"
                >
                  {t("There are no open rooms right now.")}{" "}
                  <Link
                    href="/click-speed-test"
                    className="inline-flex min-h-11 items-center font-bold underline underline-offset-4"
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
              <div className="games-container grid w-full grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] justify-start gap-3 p-1.5 md:w-fit md:grid-cols-2 md:gap-6 md:p-2">
                {listGames?.map(({game, full}, i) => (
                  <CardGame
                    key={game.key}
                    game={game}
                    roomNumber={i}
                    full={full}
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
