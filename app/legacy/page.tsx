"use client";
import {getDatabase, onValue, ref} from "@firebase/database";
import {useRouter, useSearchParams} from "next/navigation";
import React, {useEffect, useState} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {CardGame} from "components/CardGame";
import CreateSection from "components/CreateSection/CreateSection";
import {Footer} from "components/Footer";
import {GuestHome} from "components-new/GuestHome";
import {Loading} from "components-new/Loading";
import {useAuth} from "contexts/AuthContext";
import {useGame} from "contexts/GameContext";
import {useOpenRoom} from "hooks/useOpenRoom";
import {Game} from "interfaces";
import {readPreference, setPreference} from "lib/browser/preferences";
import {readRealtimeRoom} from "lib/game/readRealtimeRoom";
import {trackEvent} from "services/analytics";

import "../../styles/index.scss";

const Home = () => {
  const [listGames, setListGames] = useState<Game[]>([]);
  const [showNewStyleToast, setShowNewStyleToast] = useState(false);
  const router = useRouter();
  const params = useSearchParams();
  const db = getDatabase();
  const {user, gameUser, loading} = useAuth();
  const {resetGame} = useGame();
  const handleEnterGame = useOpenRoom();
  const {t} = useTranslation();

  useEffect(() => {
    if (params.get("kickedOut") === "true") {
      router.replace("/legacy");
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
        title: t("Clicks too close together"),
        text: t(
          "You left the room because the clicks came too quickly. You can play again."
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

  if (loading || !user || (user.isAnonymous && !gameUser?.username)) {
    return <GuestHome />;
  }
  // Registered players who still need a nickname use PlayerProviders' single dialog.
  if (!gameUser?.username) return <Loading />;

  return (
    <div className="legacy-lobby">
      <main data-bs-theme="light" className="main d-flex">
        {showNewStyleToast && (
          <aside
            aria-label={t("Check out our fresh new look!")}
            className="toast show mx-auto mt-2 flex-shrink-0"
          >
            <div className="d-flex gap-2 align-items-center py-3 bg-white rounded fs-5">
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
            </div>
          </aside>
        )}
        <div className="d-flex flex-lg-row flex-column w-100 flex-fill p-lg-0 px-2 py-4">
          <div className="col-lg-4 order-lg-1 create-section">
            <CreateSection />
          </div>
          <div className="col-lg-8 order-md-0 rooms-section">
            <h2>{t("Available rooms")}</h2>
            {listGames.length > 0 ? (
              <div className="row w-100 mx-0 align-content-start">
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
    </div>
  );
};

export default Home;
