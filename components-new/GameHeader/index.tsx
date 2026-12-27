import React from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {LanguageDropdown} from "components-new/LanguageDropdown";
import {useGame} from "contexts/GameContext";
import {Gear} from "icons/Gear";
import {LeftArrow} from "icons/LeftArrow";

import {GameHeaderProps} from "./types";

export const GameHeader = ({
  onOpenSettings,
  onBack,
  leaving,
  showSettings = true
}: GameHeaderProps) => {
  const {t} = useTranslation();
  const {isHost} = useGame();

  return (
    <header className="flex justify-between items-center z-10">
      <Button
        variant="outlined"
        className="min-h-11 px-1.5 py-0.5 md:px-5 md:py-1 text-base md:text-2xl flex gap-1 md:gap-2 items-center"
        onClick={onBack}
        loading={leaving}
        loadingText="Leaving…"
        aria-busy={leaving}
      >
        <LeftArrow />
        {t("Go Back!")}
      </Button>
      <div className="flex items-center gap-2 md:gap-9">
        <LanguageDropdown />
        {isHost && showSettings && (
          <Button
            variant="outlined"
            className="min-h-11 px-1.5 py-0.5 md:px-5 md:py-1 text-base md:text-2xl flex gap-1 md:gap-2 items-center"
            onClick={onOpenSettings}
            disabled={leaving}
          >
            <Gear />
            {t("Settings")}
          </Button>
        )}
      </div>
    </header>
  );
};
