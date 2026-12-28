import {getDatabase, onValue, ref} from "firebase/database";
import {useEffect, useState} from "react";

export const estimateServerNow = (offsetMs: number) => Date.now() + offsetMs;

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

// Anchor the wall clock when Firebase reports its offset. Once in a room,
// a device time correction must not move Reaction's shared signal.
const sampleClock = (value: unknown) => {
  const state = getServerTimeOffsetState(value);
  if (!state.isReady) return {...state, localNow: Date.now};
  const local = Date.now();
  const start = performance.now();
  return {
    ...state,
    localNow: () => local + Math.floor(performance.now() - start)
  };
};

export const useServerTimeOffset = () => {
  const [state, setState] = useState(() => sampleClock(null));

  useEffect(() => {
    const db = getDatabase();
    const offsetRef = ref(db, ".info/serverTimeOffset");

    return onValue(
      offsetRef,
      (snapshot) => setState(sampleClock(snapshot.val())),
      () => setState(sampleClock(null))
    );
  }, []);

  return state;
};
