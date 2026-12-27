import {useTranslation} from "react-i18next";

import {useAuth} from "contexts/AuthContext";
import {Theme, useTheme} from "contexts/ThemeContext";

export const ThemeSelector = () => {
  const {changeCustomColor, changeTheme, theme, customColor} = useTheme();
  const {user} = useAuth();
  const {t} = useTranslation();
  const canCustomize = !!user && !user.isAnonymous;
  return (
    <div className="flex flex-1 gap-1 items-center min-w-0">
      <select
        aria-label={t("Theme")}
        className="w-full min-w-0 h-11 md:h-12 px-1 rounded-md shadow-sm uppercase text-base md:text-xl font-bold bg-white text-primary-700 dark:bg-primary-400 dark:text-white"
        value={theme}
        onChange={(event) => changeTheme(event.target.value as Theme)}
      >
        <option value="blue">{t("Blue")}</option>
        <option value="pink">{t("Pink")}</option>
        {(canCustomize || theme === "custom") && (
          <option value="custom" disabled={!canCustomize}>
            {t("Custom")}
          </option>
        )}
      </select>
      {canCustomize && theme === "custom" && (
        <input
          type="color"
          aria-label={t("Theme color")}
          className="size-11 md:size-12 shrink-0 rounded cursor-pointer"
          value={customColor}
          onChange={(event) => changeCustomColor(event.target.value)}
        />
      )}
    </div>
  );
};
