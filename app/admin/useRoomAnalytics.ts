import {getDatabase, onValue, ref} from "firebase/database";
import {useEffect, useState} from "react";

import type {DesignPreference} from "interfaces/DesignPreferences";
import type {RoomStats} from "interfaces/RoomStats";
import type {RoomPeriod} from "lib/game/adminDateRange";
import {getDesignPreferences} from "services/experience";
import {getRoomStats} from "services/rooms";

type History = {selection: string; rooms: RoomStats[] | null};

export function useRoomAnalytics(
  uid: string | undefined,
  period: RoomPeriod | null
) {
  const [history, setHistory] = useState<History>();
  const [attempt, setAttempt] = useState(0);
  const [live, setLive] = useState<{uid: string; count: number | null}>();
  const [feedback, setFeedback] = useState<{
    uid: string;
    preferences: DesignPreference[] | null;
  }>();
  const start = period?.start;
  const end = period?.end;
  const selection = JSON.stringify([uid, start, end, attempt]);

  useEffect(() => {
    if (!uid) {
      setHistory(undefined);
      return;
    }
    let active = true;
    setHistory(undefined);
    const finish = (rooms: RoomStats[] | null) => {
      if (!active) return;
      active = false;
      window.clearTimeout(timer);
      setHistory({selection, rooms});
    };
    const timer = window.setTimeout(() => finish(null), 20_000);
    void getRoomStats(start, end).then(finish, () => finish(null));
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [uid, start, end, selection]);

  useEffect(() => {
    if (!uid) {
      setLive(undefined);
      setFeedback(undefined);
      return;
    }
    let active = true;
    const unsubscribe = onValue(
      ref(getDatabase(), "games"),
      (snapshot) => {
        if (active) setLive({uid, count: snapshot.size});
      },
      () => {
        if (active) setLive({uid, count: null});
      }
    );
    void getDesignPreferences().then(
      (preferences) => {
        if (active) setFeedback({uid, preferences: preferences ?? []});
      },
      () => {
        if (active) setFeedback({uid, preferences: null});
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [uid]);

  const result = history?.selection === selection ? history.rooms : undefined;
  return {
    rooms: result ?? [],
    pending: result === undefined,
    failed: result === null,
    retry: () => setAttempt((n) => n + 1),
    liveCount: live && live.uid === uid ? live.count : undefined,
    preferences:
      feedback && feedback.uid === uid ? feedback.preferences : undefined
  };
}
