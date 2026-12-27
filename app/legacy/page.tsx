/* eslint-disable @typescript-eslint/ban-ts-comment */
"use client";
import {getDatabase, onValue, ref} from "@firebase/database";
import dynamic from "next/dynamic";
import {useRouter, useSearchParams} from "next/navigation";
import React, {useEffect, useState} from "react";
import {Toast, ToastContainer} from "react-bootstrap";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {CardGame, Footer, ModalCreateUsername} from "components";
import CreateSection from "components/CreateSection/CreateSection";
import {ModalLoginProps} from "components/ModalLogin/types";
import {Loading} from "components-new/Loading";
import {useAuth} from "contexts/AuthContext";
import {useGame} from "contexts/GameContext";
import {useOpenRoom} from "hooks/useOpenRoom";
import {Game} from "interfaces";
import {readPreference, setPreference} from "lib/browser/preferences";
import {readRealtimeRoom} from "lib/game/readRealtimeRoom";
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
  const {gameUser, loading} = useAuth();
  const {resetGame} = useGame();
  const handleEnterGame = useOpenRoom();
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
        Object.entries(list ?? {}).flatMap(([key, game]) => {
          const parsed = readRealtimeRoom(game, key);
          return parsed
            ? [{...parsed.game, key, listUsers: parsed.listUsers} as Game]
            : [];
        })
      );
    });
  }, [gameUser?.username]);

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
