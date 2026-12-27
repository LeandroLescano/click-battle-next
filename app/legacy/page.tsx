/* eslint-disable @typescript-eslint/ban-ts-comment */
"use client";
import {getDatabase, onValue, ref} from "@firebase/database";
import {assessRoomJoin} from "@leandrolescano/click-battle-core";
import dynamic from "next/dynamic";
import {useRouter, useSearchParams} from "next/navigation";
import React, {useEffect, useState} from "react";
import {Toast, ToastContainer} from "react-bootstrap";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {
  CardGame,
  Footer,
  requestPassword,
  ModalCreateUsername
} from "components";
import CreateSection from "components/CreateSection/CreateSection";
import {ModalLoginProps} from "components/ModalLogin/types";
import {Loading} from "components-new/Loading";
import {useAuth} from "contexts/AuthContext";
import {useGame} from "contexts/GameContext";
import {Game} from "interfaces";
import {readPreference, setPreference} from "lib/browser/preferences";
import {trackEvent} from "services/analytics";

const ModalLogin = dynamic<ModalLoginProps>(
  () =>
    import("../../components/ModalLogin").then(
      (component) => component.ModalLogin
    ),
  {
    ssr: false
  }
);

const Home = () => {
  const [listGames, setListGames] = useState<Game[]>([]);
  const [showNewStyleToast, setShowNewStyleToast] = useState(false);
  const router = useRouter();
  const params = useSearchParams();
  const db = getDatabase();
  const {gameUser, user, loading} = useAuth();
  const {resetGame, setGame, setHasEnteredPassword} = useGame();
  const {t} = useTranslation();

  useEffect(() => {
    //If exist userKey get user from DB
    if (params.get("kickedOut") === "true") {
      router.replace("/legacy");
      //TODO: Add a global Swal mixin with heightAuto:false
      Swal.fire({
        title: t("You were kicked out by the owner"),
        icon: "error",
        confirmButtonText: "Ok",
        heightAuto: false
      });
    } else if (params.get("fullRoom") === "true") {
      router.replace("/legacy");
      Swal.fire({
        title: t("Room is full"),
        icon: "error",
        confirmButtonText: "Ok",
        heightAuto: false
      });
    } else if (params.get("suspicionOfHack") === "true") {
      router.replace("/legacy");
      Swal.fire({
        title: t("Fair play is important to us"),
        text: t(
          "Please refrain from using unauthorized tools or hacks while playing."
        ),
        icon: "warning",
        confirmButtonText: "Ok",
        heightAuto: false
      });
    }

    if (!readPreference("newStyle")) {
      setShowNewStyleToast(true);
    }
  }, []);

  useEffect(() => {
    if (!gameUser?.username) {
      setListGames([]);
      return;
    }
    resetGame();
    return onValue(ref(db, "games"), (snapshot) => {
      const list: Record<string, Game> | null = snapshot.val();
      setListGames(
        Object.entries(list ?? {})
          .filter(
            ([, game]) =>
              game?.settings && game.ownerUser && !game.cleanupTombstone
          )
          .map(([key, game]) => ({
            ...game,
            key,
            listUsers: Object.entries(game.listUsers ?? {}).map(
              ([uid, item]) => ({...item, key: uid})
            )
          }))
      );
    });
  }, [gameUser?.username]);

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
        router.push("/legacy?kickedOut=true");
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
            router.push("/legacy?fullRoom=true");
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

  // The destination page handles membership, including password checks.
  const configRoomToEnter = (game: Game) => {
    if (game.key && game.ownerUser && gameUser) {
      setGame(game);
      if (user?.uid) {
        if (game.ownerUser.key === user.uid) {
          router.push(`/game/${encodeURIComponent(game.key)}`);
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
        router.push(`/game/${encodeURIComponent(game.key)}`);
      } else {
        console.error("Error loading user to game");
      }
    }
  };

  const handleOnConfirmStyling = () => {
    trackEvent("confirm_styling");
    setPreference("newStyle", "true");
    setShowNewStyleToast(false);
    router.push("/");
  };

  const handleOnCancelStyling = () => {
    trackEvent("cancel_styling");
    setPreference("newStyle", "false");
    setShowNewStyleToast(false);
  };

  if (loading) return <Loading />;

  return (
    <>
      <ToastContainer position="top-center" className="mt-2">
        <Toast show={showNewStyleToast} animation>
          <Toast.Body className="d-flex gap-2 align-items-center py-3 bg-white rounded">
            <>
              <span className="text-dark">
                {t("Check out our fresh new look!")}
              </span>
              <button
                className="btn-click small"
                onClick={handleOnConfirmStyling}
              >
                {t("Try it now")}
              </button>
              <button
                aria-label={t("Close")}
                className="btn btn-close"
                onClick={handleOnCancelStyling}
              />
            </>
          </Toast.Body>
        </Toast>
      </ToastContainer>
      <main className="main h-100 d-flex overflow-y-auto">
        <div className="d-flex flex-md-row flex-column w-100 flex-fill p-md-0 p-4">
          <div className="col-lg-4 order-md-1 create-section">
            <CreateSection />
          </div>
          <div className="col-lg-8 order-md-0 rooms-section">
            <h2>{t("Available rooms")}</h2>
            {listGames.length > 0 ? (
              <div
                className="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4 mh-100 align-content-start"
                style={{minHeight: "90%"}}
              >
                {listGames.map((game, i) => (
                  <CardGame
                    key={game.key}
                    game={game}
                    roomNumber={i + 1}
                    handleEnterGame={() => handleEnterGame(game)}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <Footer />
      </main>
      <ModalLogin />
      <ModalCreateUsername />
    </>
  );
};

export default Home;
