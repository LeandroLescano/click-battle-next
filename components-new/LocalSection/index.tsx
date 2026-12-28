import {AntiClickCheat, GameUser} from "@leandrolescano/click-battle-core";
import {getDatabase, ref, update, increment} from "firebase/database";
import {useMemo, useRef, useState} from "react";
import {Trans, useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {useAuth} from "contexts/AuthContext";
import {useGame} from "contexts/GameContext";
import {useClassicStart} from "hooks/useClassicStart";
import {Watch} from "icons/Watch";
import {
  breadcrumb,
  metricCounter,
  metricTiming,
  withSpan
} from "observability/sentry";
import {trackEvent} from "services/analytics";

interface LocalSectionProps {
  remainingTime: number;
  canClickNow: () => boolean;
  idGame: string;
  localUser: GameUser;
  leaving: boolean;
  onRapidExit: VoidFunction;
}

function LocalSection({
  idGame,
  localUser,
  remainingTime,
  canClickNow,
  leaving,
  onRapidExit
}: LocalSectionProps) {
  const db = getDatabase();
  const {user: gUser} = useAuth();
  const {t, i18n} = useTranslation();
  const [clickFailure, setClickFailure] = useState<GameUser["key"] | null>(
    null
  );
  const [disableUI, setDisableUI] = useState(false);
  const {game, isHost, pendingClicks} = useGame();
  // 1000ms / 20 clicks = 50ms
  const antiCheat = useRef<AntiClickCheat | null>(new AntiClickCheat(50, 10));

  const showCountdown = game.status === "countdown";
  const start = game.status === "playing";
  const cantStart = !start && game.listUsers.length < 2;

  const {canStart, startRound} = useClassicStart();

  const handleClick = () => {
    const detector = antiCheat.current;
    if (leaving || remainingTime <= 0 || !detector || !canClickNow()) return;
    withSpan("handle_click", () => {
      const {shouldKick, interval, suspicionCounter} = detector.registerClick();

      breadcrumb("click", "user_clicked", {
        interval,
        suspicionCounter
      });

      if (interval !== null) {
        metricTiming("click_interval_ms", interval, undefined, 0.1);
      }

      if (shouldKick) {
        // React may batch all the clicks in a burst before disabling the button.
        antiCheat.current = null;
        setDisableUI(true);
        metricCounter("fast_click_detected");
        breadcrumb("anti-cheat", "user_kicked_for_suspicion", {
          interval,
          suspicionCounter
        });

        console.warn("click_suspicious_kick", {
          interval,
          suspicionCounter
        });

        trackEvent("kicked_suspicion_hack", {
          gameMode: "classic-speed",
          action: "kicked_suspicion_hack",
          clickInterval: interval,
          suspicionCounter
        });

        return onRapidExit();
      }

      return withSpan("firebase_update_click", async () => {
        if (localUser.clicks !== undefined && gUser) {
          const refGame = ref(db, `games/${idGame}/listUsers/${gUser.uid}`);

          breadcrumb("firebase", "update_click_request", {
            clicksBefore: localUser.clicks
          });

          try {
            const write = update(refGame, {clicks: increment(1)});
            pendingClicks.add(write);
            try {
              await write;
            } finally {
              pendingClicks.delete(write);
            }
            setClickFailure(null);
          } catch {
            setClickFailure(gUser.uid);
            metricCounter("click_save_error");
            return;
          }

          breadcrumb("firebase", "update_click_success");
        }
      });
    });
  };

  const AdditionalInfo = () => {
    let text: string | React.ReactNode;
    if (cantStart) {
      text = (
        <Trans
          i18nKey="twoPlayersRequired"
          components={{1: <br key="two-players-required-break" />}}
        />
      );
    }

    if (!isHost && !start && !showCountdown) {
      text = t(
        "The room is complete. All that remains is for the host to start the game - get ready to begin!"
      );
    }

    if (text) {
      return (
        <p className="text-2xl md:text-4xl text-center md:text-start mb-6 text-primary-500 dark:text-primary-100 max-w-md">
          {text}
        </p>
      );
    }

    return null;
  };

  const importantInfo = useMemo<string>(() => {
    if (!start && !showCountdown) {
      if (isHost) {
        return t("Press start to play");
      }
      return t("Waiting for host...");
    }

    return t("You have n clicks", {clicks: localUser.clicks});
  }, [start, showCountdown, isHost, localUser.clicks, i18n.language]);

  return (
    <>
      <div className="w-full md:w-1/2 flex flex-col px-4 md:px-0">
        <h2 className="text-2xl md:text-5xl text-center md:text-start font-extrabold tracking-wide mb-4 md:mb-12 text-primary-600 dark:text-primary-200">
          {importantInfo}
        </h2>
        <AdditionalInfo />
        <div>
          {(!isHost || start || showCountdown) && (
            <Button
              className="text-xl md:text-4xl w-full md:w-9/12 px-3.5 md:px-5 py-3 md:py-4"
              disabled={!start || leaving || disableUI || remainingTime <= 0}
              onClick={handleClick}
            >
              Click
            </Button>
          )}
          {isHost && !start && !showCountdown && (
            <Button
              className="text-xl md:text-4xl w-full md:w-9/12 px-3.5 md:px-5 py-3 md:py-4"
              disabled={leaving || !canStart}
              onClick={startRound}
            >
              {t("Start!")}
            </Button>
          )}
          {start && clickFailure && clickFailure === gUser?.uid && (
            <p
              role="alert"
              className="text-lg text-primary-600 dark:text-primary-100"
            >
              {t("Couldn’t save that click. Try again.")}
            </p>
          )}
          <h2 className="flex items-center gap-3 md:gap-6 font-semibold text-3xl md:text-6xl mt-5 md:mt-10 justify-center md:justify-start">
            <Watch /> 00:{String(remainingTime).padStart(2, "0")}
          </h2>
        </div>
      </div>
    </>
  );
}

export default LocalSection;
