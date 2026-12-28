"use client";

import {usePathname} from "next/navigation";
import type {ReactNode} from "react";
import {useTranslation} from "react-i18next";

import {Recovery} from "components-new/Recovery";
import {UsernameModal} from "components-new/UsernameModal";
import {parseRoomPathSegment} from "lib/game/invitation";
import {ServerTimeContext, useFirebaseClock} from "lib/game/serverTimeOffset";
import {firebaseConfig} from "resources/config";

import {AuthProvider} from "./AuthContext";
import {GameProvider} from "./GameContext";

export default function PlayerProviders({children}: {children: ReactNode}) {
  if (!firebaseConfig.apiKey)
    return <WithoutSession>{children}</WithoutSession>;
  return (
    <AuthProvider>
      <PlayerClock>
        <GameProvider>
          <>
            {children}
            <UsernameModal />
          </>
        </GameProvider>
      </PlayerClock>
    </AuthProvider>
  );
}

function PlayerClock({children}: {children: ReactNode}) {
  const path = usePathname();
  const clock = useFirebaseClock(path === "/" || path.startsWith("/game/"));
  return (
    <ServerTimeContext.Provider value={clock}>
      {children}
    </ServerTimeContext.Provider>
  );
}

// A deployment without the public key cannot start Auth. Keep server-rendered
// rankings, single-player pages and genuine not-found responses available.
function WithoutSession({children}: {children: ReactNode}) {
  const path = usePathname();
  const {t} = useTranslation();
  const room = path.match(/^\/game\/([^/]+)$/);
  if (
    !["/", "/legacy", "/admin"].includes(path) &&
    !(room && parseRoomPathSegment(room[1]))
  )
    return <>{children}</>;

  return (
    <Recovery
      message={t("We couldn’t load this page.")}
      home="/click-speed-test"
      homeLabel={t("Try the Click Speed Test")}
    />
  );
}
