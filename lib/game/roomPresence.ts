import type {RoomUser} from "@leandrolescano/click-battle-core";
import {
  type Database,
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  runTransaction,
  serverTimestamp
} from "firebase/database";
import {Timestamp} from "firebase/firestore";

import type {Game} from "interfaces";

import {canCloseHostedRoom} from "./compatRoomExit";
import {guestTab} from "./guestTab";
import {
  bootstrapLegacyHostLease,
  clearHostDisconnectSignal,
  getHostDisconnectSignalPath,
  HOST_LEASE_HEARTBEAT_MS,
  renewHostLease,
  replaceHostLeaseSession
} from "./hostLease";
import {getHostSession} from "./hostSession";
import {readRealtimeRoom} from "./readRealtimeRoom";

type Exit =
  | "/"
  | "/?otherTab=true"
  | "/?joinFailed=true"
  | "/?fullRoom=true"
  | "/?kickedOut=true";

// One lifetime per signed-in player and room. Changing the invitation URL,
// locale or password prompt must not unregister the current connection.
export function watchRoomPresence(
  db: Database,
  room: string,
  uid: string,
  exit: (path: Exit) => void
) {
  const player = ref(db, `games/${room}/listUsers/${uid}`);
  let guest:
    | {
        name: string;
        password?: string | null;
        start?: Game["startTime"];
        clicks: number;
      }
    | undefined;
  let host: string | undefined;
  let held = false;
  let claiming: Promise<void> | undefined;
  let signalled = false;
  let clearing = false;
  let heartbeat: number | undefined;
  let disconnect: ReturnType<typeof onDisconnect> | undefined;
  let connected = false;
  let stopped = false;
  let connection = 0;
  const tab = guestTab(room, uid, () => leave("/?otherTab=true"));

  function leave(path: Exit) {
    if (stopped) return;
    stop();
    exit(path);
  }

  function clearSignal() {
    if (!host || !signalled || !connected || clearing || !held || stopped)
      return;
    clearing = true;
    void clearHostDisconnectSignal(db, room, host)
      .catch(console.error)
      .finally(() => {
        clearing = false;
      });
  }

  // Re-read from the server after the disconnect handler has been armed.
  // A newer occupant, a changed password or a closed room wins over a retry.
  async function restoreGuest(attempt: number) {
    if (!guest) return;
    const snapshot = await get(ref(db, "games/" + room));
    if (attempt !== connection || stopped) return;
    const current = readRealtimeRoom(snapshot.val(), room, uid);
    if (!current || current.isHost) return leave("/");
    if (current.kickedOut) return leave("/?kickedOut=true");
    if (current.isRoomFull) return leave("/?fullRoom=true");
    if (current.localUser) return;
    if ((current.game.settings.password || null) !== (guest.password || null))
      return leave("/?joinFailed=true");
    const sameRound = guest.start === current.game.startTime;
    const data = {
      clicks: sameRound ? guest.clicks : 0,
      rol: "visitor",
      username: guest.name,
      enterDate: Timestamp.now()
    };
    await runTransaction(
      player,
      (existing) =>
        existing || stopped || attempt !== connection ? undefined : data,
      {applyLocally: false}
    );
  }

  function arm(recoverGuest = false) {
    if (!connected || stopped || disconnect) return;
    const attempt = connection;
    if (host && held) {
      const session = host;
      disconnect = onDisconnect(
        ref(db, getHostDisconnectSignalPath(room, session))
      );
      void disconnect
        .set({disconnectedAt: serverTimestamp()})
        .then(() => {
          if (attempt === connection) clearSignal();
        })
        .catch(console.error);
      heartbeat = window.setInterval(() => {
        void renewHostLease(db, room, uid, session).catch(console.error);
      }, HOST_LEASE_HEARTBEAT_MS);
    } else if (guest) {
      disconnect = onDisconnect(player);
      void disconnect
        .remove()
        .then(() => {
          if (recoverGuest && !stopped && attempt === connection)
            return restoreGuest(attempt);
        })
        .catch(() => {
          if (attempt === connection && connected) leave("/?joinFailed=true");
        });
    }
  }

  const unsubscribe = onValue(ref(db, ".info/connected"), (snapshot) => {
    const next = snapshot.val() === true;
    if (stopped || next === connected) return;
    connected = next;
    connection++;
    if (connected) arm(connection > 1);
    else {
      // Firebase runs and discards onDisconnect operations on each loss.
      disconnect = undefined;
      window.clearInterval(heartbeat);
    }
  });

  function update(
    game: Game,
    local: RoomUser | undefined,
    hasSignal: boolean,
    resume: VoidFunction
  ) {
    if (stopped) return false;
    if (game.ownerUser.key !== uid) {
      if (host) {
        leave("/");
        return false;
      }
      if (!tab.ready(resume)) return false;
      if (local && !local.kickOut) {
        guest = {
          name: local.username,
          password: game.settings.password,
          start: game.startTime,
          clicks: local.clicks ?? 0
        };
        arm();
      }
      return true;
    }
    host ??= getHostSession(room, uid);
    signalled = hasSignal;
    const lease = game.hostLease;
    if (lease && lease.ownerId !== uid) {
      leave("/");
      return false;
    }
    if (lease?.sessionId === host) {
      held = true;
      arm();
      clearSignal();
    } else if (lease && held) {
      // Another tab took over an established lease. Never fight it by
      // reacting to each other's transaction with a new transaction.
      leave("/");
      return false;
    } else if (!claiming) {
      const claim = lease
        ? replaceHostLeaseSession(db, room, uid, host, lease.sessionId)
        : bootstrapLegacyHostLease(db, room, uid, host);
      claiming = claim
        .then(({committed, snapshot}) => {
          if (!committed && snapshot.val()?.sessionId !== host) leave("/");
        })
        .catch(() => leave("/?joinFailed=true"))
        .finally(() => {
          claiming = undefined;
        });
    }
    return true;
  }

  function stop(removeSeat = true) {
    if (stopped) return;
    stopped = true;
    tab.release();
    unsubscribe();
    window.clearInterval(heartbeat);
    if (guest && removeSeat) void remove(player).catch(console.error);
    void disconnect?.cancel().catch(console.error);
  }

  // Explicit exits keep the server disconnect handler armed until the write
  // succeeds. A rejected exit leaves the existing subscription usable for retry.
  async function exitRoom() {
    if (stopped) return false;
    if (!connected) throw Error("Room disconnected");
    if (!host) {
      if (guest) await remove(player);
      stop(false);
      return false;
    }
    if (claiming) await claiming;
    if (stopped) return false;
    if (!held || !connected) throw Error("Inactive host");
    const session = host;
    const {committed} = await runTransaction(
      ref(db, "games/" + room),
      (current) =>
        canCloseHostedRoom(current, uid, session) ? null : undefined,
      {applyLocally: false}
    );
    stop(false);
    if (committed)
      void remove(ref(db, "roomHostDisconnects/" + room)).catch(console.error);
    return committed;
  }

  return {update, stop, exitRoom};
}
