"use client";
import dynamic from "next/dynamic";
import {usePathname} from "next/navigation";
import {useEffect, useState, type ReactNode} from "react";

import {Loading} from "components-new/Loading";
import {initializeSiteMeasurement} from "services/analytics";

const PlayerProviders = dynamic(() => import("./PlayerProviders"), {
  loading: Loading
});

const publicOnly = new Set([
  "/click-speed-test",
  "/how-to-play",
  "/about/privacy-policy",
  "/about/terms-of-service"
]);

// A direct visit to a guide or the solo test does not need an account, a
// profile read or a database connection. Once a player visits the lobby,
// keep their in-memory guest scores when they follow links and return.
export function SessionBoundary({children}: {children: ReactNode}) {
  const path = usePathname();
  const needsPlayer = !publicOnly.has(path);
  const [started, setStarted] = useState(needsPlayer);
  useEffect(() => {
    initializeSiteMeasurement();
  }, []);
  useEffect(() => {
    if (needsPlayer) setStarted(true);
  }, [needsPlayer]);
  if (!started && !needsPlayer) return <>{children}</>;
  return <PlayerProviders>{children}</PlayerProviders>;
}
