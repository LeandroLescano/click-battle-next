"use client";

import {GameMode, GameUser} from "@leandrolescano/click-battle-core";
import dynamic from "next/dynamic";
import {ReactNode, useState} from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {GameHeader} from "components-new/GameHeader";
import {Loading} from "components-new/Loading";
import {LoginModalProps} from "components-new/LoginModal/types";
import {RoomInvitePrompt} from "components-new/RoomInvitePrompt";
import {SettingsSidebar} from "components-new/SettingsSidebar";
import {useAuth} from "contexts/AuthContext";
import useGameTimer from "hooks/gameTimer";
import {useRoomGame} from "hooks/useRoomGame";
import {Game} from "interfaces";
import {RoomStats} from "interfaces/RoomStats";
import {DEFAULT_GAME_MODE} from "lib/game/gameModes";
import {getReactionRound, getReactionWinner} from "lib/game/reactionBattle";

// Load arena geometry with the route, before a guest can see the first signal.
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
    context: ModeViewContext & {remainingTime: number}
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
    renderContent: ({currentGame, localUser, remainingTime}) =>
      currentGame.status !== "ended" ? (
        <div className="classic-arena flex min-w-0 flex-1 flex-col-reverse md:flex-row gap-4 md:gap-0 justify-end md:justify-start h-full min-h-0">
          <LocalSection
            remainingTime={remainingTime}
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
      const reactionRound = getReactionRound(
        currentGame as unknown as Record<string, unknown>
      );
      const reactionWinner = getReactionWinner(
        currentGame.listUsers,
        reactionRound?.results
      );

      return (
        reactionRound?.status === "ended" &&
        Boolean(reactionWinner) &&
        (reactionWinner?.playerKey === localUser.key ||
          reactionWinner?.playerKey === localUser.username)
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

const RoomGameClientPage = () => {
  const [showSideBar, setShowSideBar] = useState(false);
  const [showInvitePrompt, setShowInvitePrompt] = useState(true);
  const {t} = useTranslation();
  const {isAuthenticated, loading: authLoading} = useAuth();

  const {
    currentGame,
    localUser,
    isHost,
    roomStats,
    serverTimeOffset,
    handleBackNavigation,
    handleInvite
  } = useRoomGame();
  const modeView = getModeView(currentGame?.gameMode);
  const shouldCelebrate = modeView.getShouldCelebrate({
    currentGame,
    localUser,
    roomStats
  });

  const {countdown, remainingTime} = useGameTimer({
    serverTimeOffset,
    disabled: !modeView.usesClassicTimer,
    roomStats
  });

  const closeSideBar = () => {
    if (showSideBar) {
      setShowSideBar(false);
    }
  };

  return (
    <main>
      <div className="room-shell dark:text-primary-200 h-dvh flex flex-col overflow-y-auto relative">
        {authLoading ? (
          <Loading />
        ) : !isAuthenticated ? (
          <LoginModal />
        ) : !currentGame?.key || !localUser.key ? (
          <Loading />
        ) : (
          <>
            {currentGame.status === "countdown" && (
              <div className="start-countdown text-8xl md:text-9xl">
                {countdown}
              </div>
            )}
            <CelebrationResult shouldCelebrate={shouldCelebrate} />
            {isHost && (
              <SettingsSidebar
                canChangeGameMode={
                  currentGame.status === "lobby" &&
                  !currentGame.reactionCurrentRoundId
                }
                showSideBar={showSideBar}
                handleSideBar={(val: boolean) => setShowSideBar(val)}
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
            <RoomInvitePrompt
              game={currentGame}
              onDismiss={() => setShowInvitePrompt(false)}
              onInvite={handleInvite}
              onOpenSettings={() => {
                setShowInvitePrompt(false);
                setShowSideBar(true);
              }}
              show={
                showInvitePrompt &&
                isHost &&
                currentGame.status === "lobby" &&
                currentGame.listUsers.length < 2
              }
            />
            <div
              onClick={closeSideBar}
              className="room-stage flex flex-col gap-4 h-full shrink-0"
            >
              <GameHeader
                onOpenSettings={() => setShowSideBar(true)}
                onBack={handleBackNavigation}
              />
              {modeView.shouldShowRoomTitle(currentGame) ? (
                <h1 className="game-room-title truncate text-2xl md:text-6xl text-center md:text-start font-bold mb-2 text-primary-400 dark:text-primary-100">
                  {currentGame?.roomName || ""}
                </h1>
              ) : null}
              {modeView.renderContent({
                remainingTime,
                currentGame,
                localUser,
                roomStats
              })}
              <Button
                variant="outlined"
                className="room-invite text-xl md:text-2xl py-0.5 px-3 md:py-1 md:px-6 self-center md:self-end z-10"
                onClick={handleInvite}
              >
                {t("Invite friends")}
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
};

export default RoomGameClientPage;
