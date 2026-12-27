import type {GameMode} from "@leandrolescano/click-battle-core";
import React from "react";
import {useTranslation} from "react-i18next";

import {moveModeFocus} from "components-new/gameModeKeyboard";
import {useHydrated} from "hooks/useHydrated";
import {HOME_MODE_SELECTION} from "lib/game/gameModes";

type GameModeSelectionProps = {
  compact?: boolean;
  onSelect: (gameMode: Extract<GameMode, "classic-speed" | "reaction">) => void;
  selectedGameMode: GameMode;
};

export const GameModeSelection = ({
  compact = false,
  onSelect,
  selectedGameMode
}: GameModeSelectionProps) => {
  const {t} = useTranslation();
  const hydrated = useHydrated();
  const headingId = React.useId();

  return (
    <section aria-labelledby={headingId} className="w-full">
      <div
        className={
          compact
            ? "mb-2 md:mb-3"
            : "sr-only md:not-sr-only md:mb-3 md:flex md:flex-col md:gap-0.5"
        }
      >
        <h3
          id={headingId}
          className="text-base font-bold uppercase tracking-[0.08em] text-primary-500 dark:text-primary-200"
        >
          {t(compact ? "Game mode" : "Choose your battle")}
        </h3>
        {!compact && (
          <span className="text-base font-semibold text-primary-500 dark:text-primary-100">
            {t("Pick a mode, then set up your room.")}
          </span>
        )}
      </div>
      <div
        aria-label={t("Game mode")}
        className="grid grid-cols-2 gap-2 md:gap-3"
        role="radiogroup"
      >
        {HOME_MODE_SELECTION.map((mode) => {
          const selected = selectedGameMode === mode.gameMode;

          return (
            <button
              disabled={!hydrated}
              aria-checked={selected}
              className={`${
                compact
                  ? "min-h-[84px] p-2.5 md:p-3"
                  : "min-h-[92px] p-2.5 md:min-h-32 md:rounded-2xl md:p-4"
              } flex flex-col items-start rounded-xl border text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 ${
                selected
                  ? "border-primary-600 bg-primary-100 text-primary-700 dark:border-primary-100 dark:bg-primary-500 dark:text-primary-50"
                  : "border-primary-300 bg-primary-50/60 text-primary-600 hover:border-primary-500 hover:bg-primary-100 dark:border-primary-300 dark:bg-primary-600 dark:text-primary-100 dark:hover:border-primary-100 dark:hover:bg-primary-500"
              }`}
              data-testid={`home-mode-${mode.gameMode}`}
              key={mode.gameMode}
              onKeyDown={moveModeFocus}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelect(mode.gameMode)}
              role="radio"
              type="button"
            >
              <p
                className={`font-extrabold leading-none ${
                  compact ? "text-lg md:text-xl" : "text-lg md:text-2xl"
                }`}
              >
                {t(mode.titleKey)}
              </p>
              <p
                className={`mt-1.5 text-[15px] font-medium leading-tight ${
                  compact ? "md:text-base" : "md:mt-3 md:text-base"
                }`}
              >
                {t(mode.descriptionKey)}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
};
