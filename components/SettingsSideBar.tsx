import {getDatabase, ref, update} from "@firebase/database";
import React, {useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {useRoomCapacity, useSettingsPanel} from "hooks/useRoomSettings";
import {Cross} from "icons/Cross";
import {Gear} from "icons/Gear";
import {AVAILABLE_TIMES} from "resources/constants";
import {sha256} from "services/encode";
import {range} from "utils/numbers";
import {adjustRoomSettings} from "utils/room";

const Toast = Swal.mixin({
  toast: true,
  position: "bottom-end",
  showCloseButton: true,
  showConfirmButton: false,
  timer: 2500,
  timerProgressBar: true
});

export interface Settings {
  maxUsers: number;
  roomName: string | undefined;
  password?: string | null;
  timer: number;
}

type SettingsSideBarProps = {
  options: Settings;
  idGame: string;
  showSideBar: boolean;
  handleSideBar: (value: boolean) => void;
};

export const SettingsSideBar = ({
  options,
  idGame,
  showSideBar,
  handleSideBar
}: SettingsSideBarProps) => {
  const [settings, setSettings] = useState<Settings>({
    ...options,
    password: ""
  });
  const [saving, setSaving] = useState(false);
  const [deletePassword, setDeletePassword] = useState(false);
  const capacity = useRoomCapacity(showSideBar);
  const panel = useSettingsPanel(showSideBar, handleSideBar);
  const inputPassword = useRef<HTMLInputElement>(null);
  const db = getDatabase();
  const {t} = useTranslation();

  useEffect(() => {
    if (showSideBar) return;
    setDeletePassword(false);
    setSettings({
      maxUsers: options.maxUsers,
      roomName: options.roomName,
      timer: options.timer
    });
  }, [showSideBar, idGame, options.maxUsers, options.timer, options.roomName]);

  const handleUpdateSettings = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const {timer, maxUsers, roomName} = adjustRoomSettings({
        settings,
        maxUsers: capacity
      });
      const password = deletePassword
        ? null
        : settings.password
          ? await sha256(settings.password)
          : undefined;
      await update(ref(db, "games/" + idGame), {
        roomName: roomName ?? "",
        "settings/timer": timer,
        "settings/maxUsers": maxUsers,
        ...(password !== undefined ? {"settings/password": password} : {})
      });
      if (inputPassword.current) inputPassword.current.value = "";
      setSettings((current) => ({...current, password: ""}));
      setDeletePassword(false);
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
    <>
      <button
        type="button"
        aria-label={t("Settings")}
        aria-expanded={showSideBar}
        className="settings-icon"
        onClick={() => handleSideBar(true)}
      >
        <Gear />
      </button>
      <aside
        ref={panel}
        aria-hidden={!showSideBar}
        inert={!showSideBar}
        aria-label={t("Settings")}
        className={`sidebar ${showSideBar && "active"}`}
      >
        <div className="d-flex justify-content-between align-items-center">
          <h2 className="m-0">{t("Settings")}</h2>
          <button
            type="button"
            aria-label={t("Close settings")}
            className="close-icon"
            onClick={() => handleSideBar(false)}
          >
            <Cross className="size-5" />
          </button>
        </div>
        <hr />
        <div className="d-flex flex-column justify-content-between">
          <section>
            <span>{t("Room name")}</span>
            <input
              type="text"
              className="form-name mb-2"
              aria-label={t("Room name")}
              value={settings.roomName ?? ""}
              onChange={(ref) =>
                setSettings({...settings, roomName: ref.target.value})
              }
            />
          </section>
          <section>
            <span>
              {options.password ? t("Change password") : t("Set password")}
            </span>
            <div className="position-relative">
              <input
                ref={inputPassword}
                type="password"
                className="form-name mb-2 w-100"
                aria-label={t("Password")}
                value={settings.password ?? ""}
                disabled={deletePassword}
                onChange={(ref) =>
                  setSettings({...settings, password: ref.target.value})
                }
                placeholder={t("Password")}
              />
              {options.password && (
                <>
                  <div className="container-input text-end">
                    <input
                      type="checkbox"
                      className="me-2"
                      id="remove-room-password"
                      checked={deletePassword}
                      onChange={() => setDeletePassword((prev) => !prev)}
                    />
                    <span className="checkmark"></span>
                    <label htmlFor="remove-room-password">
                      {t("Delete password")}
                    </label>
                  </div>
                </>
              )}
            </div>
          </section>
          <section className="settings-users">
            <span>{t("Max number of users")}</span>
            <select
              className="form-name ms-4"
              aria-label={t("Max number of users")}
              value={settings.maxUsers}
              onChange={(ref) =>
                setSettings({...settings, maxUsers: Number(ref.target.value)})
              }
            >
              {[...Array.from(range(2, capacity + 1))].map((val, i) => (
                <option key={i} value={val}>
                  {val}
                </option>
              ))}
            </select>
          </section>
          <section className="settings-users">
            <span>{t("Timer")}</span>
            <select
              className="form-name ms-4"
              aria-label={t("Timer")}
              value={settings.timer}
              onChange={(ref) =>
                setSettings({...settings, timer: Number(ref.target.value)})
              }
            >
              {AVAILABLE_TIMES.map((val, i) => (
                <option key={i} value={val}>
                  {val}
                </option>
              ))}
            </select>
          </section>
        </div>
        <button
          className="btn-click small btn-settings"
          disabled={saving}
          onClick={handleUpdateSettings}
        >
          {t("Save settings")}
        </button>
      </aside>
    </>
  );
};
