import {useRouter} from "next/navigation";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {useAuth} from "contexts/AuthContext";
import {Game} from "interfaces";
import {readRealtimeRoom} from "lib/game/readRealtimeRoom";
import {trackEvent} from "services/analytics";

// The card is only a preview. Let the room's live listener handle the
// password and final capacity, exactly as it does for a shared link.
export function useOpenRoom() {
  const {user} = useAuth();
  const router = useRouter();
  const {t} = useTranslation();
  return (game: Game) => {
    const parsed =
      game.key && user?.uid ? readRealtimeRoom(game, game.key, user.uid) : null;
    if (!parsed || !user || !game.key) {
      void Swal.fire({
        icon: "error",
        title: t("Ups! We couldn't enter the room, please try again."),
        timer: 3000,
        timerProgressBar: true,
        heightAuto: false
      });
      return;
    }
    if (parsed.kickedOut) {
      router.push("/?kickedOut=true");
      return;
    }
    if (parsed.isRoomFull) {
      void Swal.fire({
        icon: "warning",
        title: t("Room is full"),
        toast: true,
        showConfirmButton: false,
        position: "bottom-end",
        timer: 3000
      });
      return;
    }
    // Measure lobby intent separately from the acknowledged room_joined event.
    if (!parsed.isHost)
      trackEvent("enter_room", {
        action: "enter_room",
        gameMode: game.gameMode ?? "classic-speed",
        withCustomName: !!game.roomName,
        withPassword: !!game.settings.password,
        maxUsers: game.settings.maxUsers,
        isRegistered: !user.isAnonymous
      });
    router.push("/game/" + encodeURIComponent(game.key));
  };
}
