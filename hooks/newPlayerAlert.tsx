import type {GameUser} from "@leandrolescano/click-battle-core";
import {useEffect, useState} from "react";
import {useTranslation} from "react-i18next";

import {useTabFocus} from "./tabFocus";

export const useNewPlayerAlert = (
  listUsers: GameUser[],
  localUser: GameUser
) => {
  const {t} = useTranslation();
  const title = t("New opponent!");
  const [newUser, setNewUser] = useState(false);
  const isFocused = useTabFocus();
  const shouldAlert =
    !isFocused && listUsers.length > 1 && localUser.rol === "owner";

  useEffect(() => {
    if (!shouldAlert) {
      setNewUser(false);
      return;
    }
    if (!newUser) return;
    const previous = document.title;
    document.title = title;
    // One optional cue. Browsers can block playback on a background tab.
    const audio = new Audio("/sounds/new-player.mp3");
    audio.volume = 0.2;
    void audio.play().catch(() => {
      /* The tab title remains available. */
    });
    return () => {
      audio.pause();
      if (document.title === title) document.title = previous;
    };
  }, [shouldAlert, newUser, title]);
  return {setNewUser};
};
