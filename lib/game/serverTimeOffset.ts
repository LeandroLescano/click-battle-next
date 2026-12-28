import {getDatabase, onValue, ref} from "firebase/database";
import {createContext, useContext, useEffect, useState} from "react";

export type ServerTimeOffsetState = {
  offsetMs: number;
  isReady: boolean;
};

export const getServerTimeOffsetState = (
  value: unknown
): ServerTimeOffsetState =>
  typeof value === "number" && Number.isFinite(value)
    ? {offsetMs: value, isReady: true}
    : {offsetMs: 0, isReady: false};

// Use one time base for the room list, Classic and Reaction. Re-anchor only
// when Firebase delivers another sample, not when the OS corrects its clock.
const sampleClock = (value: unknown) => {
  const state = getServerTimeOffsetState(value);
  if (!state.isReady) return {...state, localNow: Date.now, serverNow: null};
  const local = Date.now();
  const start = performance.now();
  const localNow = () => local + Math.floor(performance.now() - start);
  return {...state, localNow, serverNow: () => localNow() + state.offsetMs};
};

const pending = sampleClock(null);
export const ServerTimeContext = createContext(pending);
export const useServerTimeOffset = () => useContext(ServerTimeContext);

// Changing rooms must not pair a cached Firebase offset with a new wall
// clock. Keep the first subscription for the rest of this player session.
export const useFirebaseClock = (needed: boolean) => {
  const [state, setState] = useState(pending);
  const active = needed || state.isReady;

  useEffect(() => {
    if (!active) return;
    const db = getDatabase();
    const offsetRef = ref(db, ".info/serverTimeOffset");

    return onValue(
      offsetRef,
      (snapshot) => setState(sampleClock(snapshot.val())),
      () => setState(sampleClock(null))
    );
  }, [active]);

  return state;
};
