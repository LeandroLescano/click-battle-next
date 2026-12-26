"use client";

import dynamic from "next/dynamic";
import {useSearchParams} from "next/navigation";
import {useEffect} from "react";

import {GuestHome} from "components-new/GuestHome";
import {Loading} from "components-new/Loading";
import {useAuth} from "contexts/AuthContext";
import {trackEvent} from "services/analytics";

const Lobby = dynamic(() => import("./page-client"), {
  ssr: false,
  loading: Loading
});

export default function HomeEntry() {
  const {gameUser, user, loading} = useAuth();
  const entry = useSearchParams().get("entry_point");
  useEffect(() => {
    if (entry === "click_speed_test")
      trackEvent("click_speed_test_lobby_view", {entry_point: entry});
  }, [entry]);

  if (loading || !user || (user.isAnonymous && !gameUser?.username))
    return <GuestHome />;
  return <Lobby key={user.uid} />;
}
