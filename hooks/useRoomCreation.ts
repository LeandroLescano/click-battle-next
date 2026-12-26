import {normalizeRoomCreation} from "@leandrolescano/click-battle-core";
import {getDatabase, push, ref, serverTimestamp, set} from "firebase/database";
import {useRouter} from "next/navigation";
import {useRef, useState} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {useAuth} from "contexts/AuthContext";
import {useGame} from "contexts/GameContext";
import {useRoomCapacity} from "hooks/useRoomSettings";
import {Room} from "interfaces";
import {roomWait} from "lib/analytics/roomWait";
import {DEFAULT_GAME_MODE} from "lib/game/gameModes";
import {buildInitialHostLease} from "lib/game/hostLease";
import {getHostSession} from "lib/game/hostSession";
import {DEFAULT_VALUES} from "resources/constants";
import {trackEvent} from "services/analytics";
import {sha256} from "services/encode";

// Both entry forms use one atomic write. A partial room without its owner
// is rejected by the membership rules and must never appear in the lobby.
export function useRoomCreation() {
  const [creating, setCreating] = useState(false);
  const pending = useRef(false);
  const {user, gameUser} = useAuth();
  const [room, setRoom] = useState<Partial<Room>>({
    gameMode: DEFAULT_GAME_MODE,
    maxUsers: DEFAULT_VALUES.MIN_USERS,
    timer: DEFAULT_VALUES.DEFAULT_TIMER
  });
  const capacity = useRoomCapacity(Boolean(gameUser?.username), true);
  const {setGame} = useGame();
  const router = useRouter();
  const {t} = useTranslation();
  const handleUpdateRoom = (data: Partial<Room>) =>
    setRoom((prev) => ({...prev, ...data}));
  const handleCreate = async () => {
    const username = gameUser?.username;
    if (pending.current || !username || !user?.uid) return;
    pending.current = true;
    setCreating(true);
    try {
      const target = push(ref(getDatabase(), "games"));
      const key = target.key;
      if (!key) throw Error("Could not allocate a room");
      const {room: game, isProtected} = normalizeRoomCreation(
        {
          ...room,
          roomName: room.name?.trim() || t("Name's room", {name: username})
        },
        {username, key: user.uid},
        {
          defaultTimer: DEFAULT_VALUES.DEFAULT_TIMER,
          minTimer: DEFAULT_VALUES.MIN_TIMER,
          maxTimer: DEFAULT_VALUES.MAX_TIMER,
          minUsers: DEFAULT_VALUES.MIN_USERS,
          maxUsers: capacity
        },
        {
          key,
          created: serverTimestamp(),
          storedPassword: room.password ? await sha256(room.password) : null
        }
      );
      const sessionId = getHostSession(key, user.uid);
      await set(target, {
        ...game,
        listUsers: {[user.uid]: {username, clicks: 0, rol: "owner"}},
        hostLease: buildInitialHostLease(user.uid, sessionId)
      });
      roomWait.created(key);
      trackEvent("create_room", {
        action: "create_room",
        withCustomName: Boolean(room.name?.trim()),
        withPassword: isProtected,
        maxUsers: game.settings.maxUsers,
        gameMode: game.gameMode,
        isRegistered: !user.isAnonymous
      });
      setGame(game);
      router.push("/game/" + key);
    } catch {
      pending.current = false;
      setCreating(false);
      void Swal.fire({
        icon: "error",
        title: t("Ups! We couldn't create the room, please try again.")
      });
    }
  };
  return {capacity, creating, gameUser, handleCreate, handleUpdateRoom, room};
}
