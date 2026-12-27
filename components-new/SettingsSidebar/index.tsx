import {getDatabase, ref, update} from "@firebase/database";
import {clsx} from "clsx";
import React, {useEffect, useState, useRef} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {Button} from "components-new/Button";
import {GameModeSelection} from "components-new/GameModeSelection";
import {Input} from "components-new/Input";
import {Select} from "components-new/Select";
import {useRoomCapacity, useSettingsPanel} from "hooks/useRoomSettings";
import {Cross} from "icons/Cross";
import {roomCapacityBounds} from "lib/game/compatRoomSettings";
import {getWebModeSettings, isReactionMode} from "lib/game/gameModes";
import {AVAILABLE_TIMES} from "resources/constants";
import {sha256} from "services/encode";
import {range} from "utils/numbers";
import {adjustRoomSettings} from "utils/room";

import {Settings, SettingsSidebarProps} from "./types";
import "./styles.scss";

const Toast = Swal.mixin({
  toast: true,
  position: "bottom-end",
  showCloseButton: true,
  showConfirmButton: false,
  timer: 2500,
  timerProgressBar: true
});

export const SettingsSidebar = ({
  canChangeGameMode,
  playerCount,
  options,
  idGame,
  showSideBar,
  handleSideBar
}: SettingsSidebarProps) => {
  // Only edited fields belong to the local draft. A later room snapshot can
  // update every other control even while the panel is open.
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const settings: Settings = {...options, password: "", ...draft};
  const [saving, setSaving] = useState(false);
  const capacity = useRoomCapacity(showSideBar);
  const {min, max} = roomCapacityBounds(playerCount, capacity);
  const liveMin = useRef(min);
  liveMin.current = min;
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const panel = useSettingsPanel(showSideBar, handleSideBar);
  const db = getDatabase();
  const {t} = useTranslation();
  const showTimerField = !isReactionMode(settings.gameMode);

  useEffect(() => {
    if (!showSideBar) setDraft({});
  }, [idGame, showSideBar]);

  const saveSettings = async (removePassword = false) => {
    if (saving) return;
    setSaving(true);
    try {
      const room = ref(db, `games/${idGame}`);
      if (removePassword) {
        // Deletion must not also commit unsaved timer, name or mode edits.
        await update(room, {"settings/password": null});
      } else {
        const {roomName, maxUsers, timer, gameMode} = adjustRoomSettings({
          settings,
          maxUsers: max
        });
        // Omitting a path preserves it in RTDB. A blank password is not a deletion.
        const password = settings.password
          ? await sha256(settings.password)
          : undefined;
        if (!active.current) return;
        await update(room, {
          ...(draft.roomName !== undefined ? {roomName: roomName ?? ""} : {}),
          ...(draft.maxUsers !== undefined
            ? {"settings/maxUsers": Math.max(liveMin.current, maxUsers)}
            : {}),
          ...(draft.timer !== undefined ? {"settings/timer": timer} : {}),
          ...(password ? {"settings/password": password} : {}),
          ...(canChangeGameMode && gameMode !== options.gameMode
            ? {gameMode, modeSettings: getWebModeSettings(gameMode)}
            : {})
        });
      }
      setDraft((current) => (removePassword ? {...current, password: ""} : {}));
      Toast.fire({
        title: t("Settings updated"),
        icon: "success"
      });
    } catch (error) {
      console.error(error);
      Toast.fire({
        title: t("There was an error"),
        icon: "error"
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside
      ref={panel}
      aria-label={t("Settings")}
      inert={!showSideBar}
      className={clsx("sidebar", {active: showSideBar})}
    >
      <div className="min-w-0 w-full p-4 sm:px-10 sm:py-8 md:py-10">
        <div className="flex justify-between items-center mb-3 md:mb-6">
          <h2 className="font-extrabold text-primary-600 dark:text-primary-100 text-3xl md:text-5xl">
            {t("Settings")}
          </h2>
          <button
            type="button"
            aria-label={t("Close settings")}
            className="p-1.5"
            onClick={() => handleSideBar(false)}
          >
            <Cross className="size-8" />
          </button>
        </div>
        <fieldset
          disabled={saving}
          className="flex min-w-0 flex-col justify-between gap-2 md:gap-4"
        >
          <Input
            label={t("Room name")}
            labelClassName="text-primary-500 dark:text-primary-200 text-base md:text-lg"
            type="text"
            className="h-11 md:h-12 text-base md:text-lg mb-2"
            containerClassName="flex-1"
            data-label="Room name"
            value={settings.roomName ?? ""}
            onChange={(ref) => setDraft({...draft, roomName: ref.target.value})}
          />
          <div>
            <Input
              label={
                options.password ? t("Change password") : t("Set password")
              }
              labelClassName="text-primary-500 dark:text-primary-200 text-base md:text-lg"
              type="password"
              value={settings.password ?? ""}
              autoComplete="new-password"
              className="h-11 md:h-12 text-base md:text-lg mb-2"
              containerClassName="flex-1"
              data-label="Password"
              onChange={(ref) =>
                setDraft({...draft, password: ref.target.value})
              }
              placeholder={t("Password")}
            />
            {options.password && (
              <button
                type="button"
                className="min-h-11 text-lg underline underline-offset-4 cursor-pointer"
                onClick={() => saveSettings(true)}
              >
                {t("Delete password")}
              </button>
            )}
          </div>
          {canChangeGameMode && (
            <GameModeSelection
              compact
              onSelect={(gameMode) => setDraft({...draft, gameMode})}
              selectedGameMode={settings.gameMode}
            />
          )}
          <Select
            label={t("Max number of users")}
            labelClassName="text-primary-500 dark:text-primary-200 text-base md:text-lg"
            className="mb-2 h-11 md:h-12 text-base md:text-lg"
            containerClassName="flex-1"
            data-label="Max number of users"
            value={Math.min(max, Math.max(min, settings.maxUsers))}
            onChange={(ref) =>
              setDraft({...draft, maxUsers: Number(ref.target.value)})
            }
          >
            {[...Array.from(range(min, max + 1))].map((val, i) => (
              <option key={i} value={val}>
                {val}
              </option>
            ))}
          </Select>
          {showTimerField && (
            <Select
              label={t("Timer")}
              labelClassName="text-primary-500 dark:text-primary-200 text-base md:text-lg"
              className="mb-2 h-11 md:h-12 text-base md:text-lg"
              containerClassName="flex-1"
              data-label="Timer"
              value={settings.timer}
              onChange={(ref) =>
                setDraft({...draft, timer: Number(ref.target.value)})
              }
            >
              {AVAILABLE_TIMES.map((val, i) => (
                <option key={i} value={val}>
                  {val}
                </option>
              ))}
            </Select>
          )}
          <Button
            className="min-h-12 w-full py-2 px-3 md:py-4 md:px-5 text-lg md:text-3xl mt-4"
            onClick={() => saveSettings()}
            loading={saving}
          >
            {t("Save settings")}
          </Button>
        </fieldset>
      </div>
    </aside>
  );
};
