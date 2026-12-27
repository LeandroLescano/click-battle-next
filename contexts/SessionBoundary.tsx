"use client";
import {usePathname} from "next/navigation";
import {lazy, useEffect, useState, type ReactNode} from "react";

import {initializeSiteMeasurement} from "services/analytics";

// Keep providers out of public-only routes. A loading boundary around the
// whole document would commit 200 before a malformed room can return 404.
const PlayerProviders = lazy(() => import("./PlayerProviders"));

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
