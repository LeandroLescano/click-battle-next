"use client";

import {GameMode, GameUser} from "@leandrolescano/click-battle-core";
import dynamic from "next/dynamic";
import {ReactNode, useEffect, useState} from "react";
import {useTranslation} from "react-i18next";

import {GameHeader} from "components-new/GameHeader";
import {Loading} from "components-new/Loading";
import {LoginModalProps} from "components-new/LoginModal/types";
import {Recovery} from "components-new/Recovery";
import {RoomInvitePrompt} from "components-new/RoomInvitePrompt";
import {SettingsSidebar} from "components-new/SettingsSidebar";
import {useAuth} from "contexts/AuthContext";
import useGameTimer from "hooks/gameTimer";
import {useRoomGame} from "hooks/useRoomGame";
import {Game} from "interfaces";
import {RoomStats} from "interfaces/RoomStats";
import {canEditRoomSettings} from "lib/game/compatRoomSettings";
import {DEFAULT_GAME_MODE} from "lib/game/gameModes";
import {getReactionRound, getReactionWinner} from "lib/game/reactionBattle";

// Load arena geometry with the route, before a guest can see the first signal.
import "components-new/OpponentSection/styles.scss";
import "components-new/ReactionBattle/styles.scss";
import "./room.scss";

const OpponentSection = dynamic(
  () => import("../../../components-new/OpponentSection")
);
const LocalSection = dynamic(
  () => import("../../../components-new/LocalSection")
);
const CelebrationResult = dynamic(
  () => import("../../../components-new/CelebrationResult")
);
const ResultSection = dynamic(
  () => import("../../../components-new/ResultSection")
);
const ReactionBattle = dynamic(
  () => import("../../../components-new/ReactionBattle")
);
const LoginModal = dynamic<LoginModalProps>(
  () =>
    import("../../../components-new/LoginModal").then(
      (component) => component.LoginModal
    ),
  {
    ssr: false
  }
);

type ModeViewContext = {
  currentGame: Game;
  localUser: GameUser;
  roomStats: {current: RoomStats};
};

type ModeView = {
  renderContent: (
    context: ModeViewContext & {
      remainingTime: number;
      canClickNow: () => boolean;
      leaving: boolean;
      onRapidExit: VoidFunction;
    }
  ) => ReactNode;
  shouldShowRoomTitle: (game: Game) => boolean;
  usesClassicTimer: boolean;
  getShouldCelebrate: (context: ModeViewContext) => boolean | undefined;
};

const modeViews: Partial<Record<GameMode, ModeView>> = {
  "classic-speed": {
    usesClassicTimer: true,
    shouldShowRoomTitle: (game) => game.status !== "ended",
    getShouldCelebrate: () => undefined,
    renderContent: ({
      currentGame,
      localUser,
      remainingTime,
      canClickNow,
      leaving,
      onRapidExit
    }) =>
      currentGame.status !== "ended" ? (
        <div className="classic-arena flex min-w-0 flex-1 flex-col-reverse md:flex-row gap-4 md:gap-0 justify-end md:justify-start h-full min-h-0">
          <LocalSection
            key={JSON.stringify([currentGame.key, localUser.key])}
            leaving={leaving}
            onRapidExit={onRapidExit}
            remainingTime={remainingTime}
            canClickNow={canClickNow}
            idGame={currentGame.key || ""}
            localUser={localUser}
          />
          <OpponentSection
            localUserKey={localUser?.key || ""}
            maxUsers={currentGame.settings.maxUsers}
          />
        </div>
      ) : (
        <ResultSection />
      )
  },
  reaction: {
    usesClassicTimer: false,
    shouldShowRoomTitle: () => true,
    getShouldCelebrate: ({currentGame, localUser}) => {
      const reactionRound = getReactionRound(currentGame);
      const reactionWinner = getReactionWinner(
        currentGame.listUsers,
        reactionRound?.results
      );

      return (
        reactionRound?.status === "ended" &&
        Boolean(reactionWinner) &&
        reactionWinner?.playerKey === (localUser.key || localUser.username)
      );
    },
    renderContent: ({currentGame, localUser, roomStats}) => (
      <ReactionBattle
        idGame={currentGame.key || ""}
        localUser={localUser}
        roomStats={roomStats}
      />
    )
  }
};

const getModeView = (mode?: GameMode | null) =>
  modeViews[mode || DEFAULT_GAME_MODE] || modeViews[DEFAULT_GAME_MODE]!;

// Keep the room subscription alive while offering an escape from a stalled connection.
function PendingRoom() {
  const {t} = useTranslation();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), 12_000);
    return () => window.clearTimeout(id);
  }, []);
  return slow ? (
    <Recovery
      message={t("Still connecting to the room. You can wait or try again.")}
    />
  ) : (
    <main>
      <Loading />
    </main>
  );
}

const RoomGameClientPage = ({gameID}: {gameID: string}) => {
  const {t} = useTranslation();
  const [showSideBar, setShowSideBar] = useState(false);
  const {isAuthenticated, loading: authLoading} = useAuth();

  const {
    currentGame,
    localUser,
    isHost,
    roomStats,
    serverNow,
    leaving,
    rapidExitFailed,
    handleRapidExit,
    handleBackNavigation,
    handleInvite,
    error
  } = useRoomGame(gameID);
  const modeView = getModeView(currentGame?.gameMode);
  const canEdit = Boolean(
    isHost && currentGame && canEditRoomSettings(currentGame) && !leaving
  );
  useEffect(() => {
    if (!canEdit) setShowSideBar(false);
  }, [canEdit]);
  const shouldCelebrate = modeView.getShouldCelebrate({
    currentGame,
    localUser,
    roomStats
  });

  const {
    countdown,
    remainingTime,
    canClickNow,
    timeUnavailable,
    roundError,
    retryRound,
    waitingForClicks
  } = useGameTimer({
    serverNow,
    disabled: Boolean(error) || leaving || !modeView.usesClassicTimer,
    roomStats
  });

  if (error) return <Recovery message={t("Couldn’t load this room.")} />;
  if (rapidExitFailed)
    return (
      <Recovery
        message={t("Couldn’t leave the room. Try again.")}
        retry={handleRapidExit}
      />
    );
  if (authLoading || waitingForClicks || (isAuthenticated && !currentGame?.key))
    return <PendingRoom />;
  if (roundError || timeUnavailable)
    return (
      <Recovery
        message={t("Unable to update the round. Try again.")}
        retry={roundError ? retryRound : undefined}
      />
    );

  return (
    <main>
      <div className="room-shell dark:text-primary-200 h-dvh flex flex-col overflow-y-auto relative">
        {!isAuthenticated ? (
          <LoginModal />
        ) : !localUser.key ? (
          <Loading />
        ) : (
          <>
            {currentGame.status === "countdown" && (
              <div className="start-countdown text-8xl md:text-9xl">
                {countdown}
              </div>
            )}
            <CelebrationResult shouldCelebrate={shouldCelebrate} />
            {canEdit && (
              <SettingsSidebar
                key={currentGame.key}
                playerCount={currentGame.listUsers.length}
                canChangeGameMode={
                  currentGame.status === "lobby" &&
                  !currentGame.reactionCurrentRoundId
                }
                showSideBar={showSideBar}
                handleSideBar={setShowSideBar}
                idGame={currentGame.key || ""}
                options={{
                  maxUsers: currentGame?.settings.maxUsers || 2,
                  gameMode:
                    currentGame.gameMode === "reaction"
                      ? "reaction"
                      : "classic-speed",
                  roomName: currentGame?.roomName,
                  password: currentGame?.settings.password,
                  timer: currentGame?.settings.timer || 10
                }}
              />
            )}
            <div className="room-stage flex flex-col gap-4 h-full shrink-0">
              <GameHeader
                showSettings={canEdit}
                onOpenSettings={() => setShowSideBar(true)}
                onBack={handleBackNavigation}
                leaving={leaving}
              />
              {modeView.shouldShowRoomTitle(currentGame) ? (
                <h1 className="game-room-title truncate text-2xl md:text-6xl text-center md:text-start font-bold mb-2 text-primary-400 dark:text-primary-100">
                  {currentGame?.roomName || ""}
                </h1>
              ) : null}
              {modeView.renderContent({
                leaving,
                onRapidExit: handleRapidExit,
                remainingTime,
                canClickNow,
                currentGame,
                localUser,
                roomStats
              })}
              <RoomInvitePrompt
                key={currentGame.key}
                game={currentGame}
                isHost={canEdit}
                onInvite={handleInvite}
                onOpenSettings={() => setShowSideBar(true)}
              />
            </div>
          </>
        )}
      </div>
    </main>
  );
};

export default RoomGameClientPage;
