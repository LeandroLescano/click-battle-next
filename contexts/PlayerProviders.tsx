"use client";

import type {ReactNode} from "react";

import {UsernameModal} from "components-new/UsernameModal";

import {AuthProvider} from "./AuthContext";
import {GameProvider} from "./GameContext";

export default function PlayerProviders({children}: {children: ReactNode}) {
  return (
    <AuthProvider>
      <GameProvider>
        <>
          {children}
          <UsernameModal />
        </>
      </GameProvider>
    </AuthProvider>
  );
}
