import type {HostDisconnectSignal} from "interfaces";

import {currentHostSessionId} from "./hostPresence.ts";
import {isRoomKey} from "./invitation.ts";

type Signals = Record<string, Record<string, HostDisconnectSignal>>;
type Listen = (
  room: string,
  session: string,
  receive: (value: unknown) => void,
  fail: () => void
) => () => void;

type Watch = {session: string; ready: boolean; stop?: () => void};

// Observe only the current lease of each listed room. The collection can
// contain old disconnects even when no room is currently available.
export function lobbySignals(
  listen: Listen,
  changed: () => void,
  failed: () => void
) {
  const values: Signals = Object.create(null);
  const watches = new Map<string, Watch>();
  let closed = false;
  let scheduled = false;
  const notify = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (!closed) changed();
    });
  };

  function remove(key: string, watch: Watch) {
    watches.delete(key);
    delete values[key];
    watch.stop?.();
  }

  function sync(rooms: Record<string, unknown> | null) {
    if (closed) return;
    for (const [key, watch] of watches) {
      if (currentHostSessionId(rooms?.[key]) !== watch.session)
        remove(key, watch);
    }
    for (const [key, room] of Object.entries(rooms ?? {})) {
      if (closed || watches.has(key)) continue;
      const session = currentHostSessionId(room);
      if (!session || !isRoomKey(session)) continue;

      const watch: Watch = {session, ready: false};
      watches.set(key, watch);
      watch.stop = listen(
        key,
        session,
        (raw) => {
          if (watches.get(key) !== watch) return;
          const at = (raw as Partial<HostDisconnectSignal> | null)
            ?.disconnectedAt;
          const hadSignal = values[key] !== undefined;
          const first = !watch.ready;
          watch.ready = true;
          if (typeof at === "number" && Number.isFinite(at) && at >= 0) {
            values[key] = {[session]: {disconnectedAt: at}};
          } else {
            delete values[key];
            if (!first && !hadSignal) return;
          }
          notify();
        },
        () => {
          if (watches.get(key) === watch) failed();
        }
      );
      // A cached result or listener failure may run inline.
      if (watches.get(key) !== watch) watch.stop();
    }
  }
  return {
    sync,
    values,
    ready: (key: string) => !closed && watches.get(key)?.ready !== false,
    close() {
      closed = true;
      for (const [key, watch] of watches) remove(key, watch);
    }
  };
}
