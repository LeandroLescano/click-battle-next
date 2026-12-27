import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle
} from "@headlessui/react";
import {GameUser} from "@leandrolescano/click-battle-core";
import {getAuth, updateProfile} from "firebase/auth";
import {Timestamp} from "firebase/firestore";
import React, {useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {Input} from "components-new/Input";
import {LanguageDropdown} from "components-new/LanguageDropdown";
import {Switch} from "components-new/Switch";
import {ThemeSelector} from "components-new/ThemeSelector";
import {useAuth} from "contexts/AuthContext";
import {Cross} from "icons/Cross";
import {isUsernameAvailable, updateUser} from "services/user";

import {ProfileModalProps} from "./types";

export const ProfileModal = ({show, onClose}: ProfileModalProps) => {
  const [localData, setLocalData] = useState<Partial<GameUser>>();
  const [usernameError, setUsernameError] = useState<
    undefined | "length" | "available" | "save"
  >();
  const [loading, setLoading] = useState(false);
  const formVersion = useRef(0);
  const invalidName =
    usernameError === "length" || usernameError === "available";

  const {t} = useTranslation();
  const {gameUser, user, updateGameUser} = useAuth();

  const onSave = async () => {
    if (loading || !gameUser) return;
    const username = localData?.username?.trim() ?? "";
    if (username.length < 3 || username.length > 25) {
      setUsernameError("length");
      return;
    }
    const version = formVersion.current;
    setLoading(true);
    try {
      const changes: Partial<GameUser> = {};
      if (username !== gameUser.username) {
        const available = await isUsernameAvailable(username);
        if (version !== formVersion.current) return;
        if (!available) {
          setUsernameError("available");
          return;
        }
        changes.username = username;
      }
      if (
        gameUser.key &&
        localData?.userPreferences?.allowEmailContact !==
          gameUser.userPreferences?.allowEmailContact
      ) {
        changes.userPreferences = {
          allowEmailContact:
            localData?.userPreferences?.allowEmailContact ?? false,
          lastFeedbackRequest: Timestamp.now()
        };
      }
      if (Object.keys(changes).length > 0) {
        if (gameUser.key) await updateUser(gameUser.key, changes);
        if (changes.username && user?.isAnonymous) {
          if (getAuth().currentUser?.uid !== user.uid) return;
          await updateProfile(user, {displayName: changes.username});
        }
        if (!user || getAuth().currentUser?.uid !== user.uid) return;
        updateGameUser(changes);
      }
      if (version === formVersion.current) onClose();
    } catch {
      if (version === formVersion.current) setUsernameError("save");
    } finally {
      if (version === formVersion.current) setLoading(false);
    }
  };

  const handleUpdateData = (data: Partial<GameUser>) => {
    setUsernameError(undefined);
    setLocalData((prev) => ({...prev, ...data}));
  };

  useEffect(() => {
    // A check started in a previous dialog must not save or dismiss a new draft.
    formVersion.current += 1;
    setLoading(false);
    setLocalData(gameUser);
    setUsernameError(undefined);
  }, [show, user?.uid]);

  return (
    <Dialog
      open={show}
      className="relative z-10 focus:outline-none"
      onClose={onClose}
    >
      <DialogBackdrop className="fixed inset-0 bg-black/30 backdrop-blur-sm" />
      <div className="fixed inset-0 flex items-start justify-center overflow-y-auto overscroll-contain p-3 dark:text-white">
        <DialogPanel className="my-auto min-w-0 w-full max-w-lg rounded-md p-4 sm:p-8 bg-primary-50 dark:bg-primary-600">
          <form
            className="min-w-0 flex flex-col gap-3 md:gap-6"
            onSubmit={(event) => {
              event.preventDefault();
              void onSave();
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <DialogTitle
                as="h2"
                className="text-3xl md:text-5xl font-extrabold text-primary-700 dark:text-primary-200"
              >
                {t("Profile")}
              </DialogTitle>
              <button
                type="button"
                aria-label={t("Close")}
                className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-primary-100 dark:hover:bg-primary-700"
                onClick={onClose}
              >
                <Cross className="size-6" />
              </button>
            </div>
            <Input
              label={t("Username")}
              labelClassName="text-primary-500 dark:text-primary-200 text-base md:text-lg"
              type="text"
              className="h-11 md:h-12 text-base md:text-lg min-w-0"
              containerClassName="flex-1"
              data-label="Username"
              autoComplete="nickname"
              readOnly={loading}
              aria-invalid={invalidName}
              descriptionClassName="mt-1 text-base font-semibold text-red-800 dark:text-red-200"
              value={localData?.username ?? ""}
              description={
                usernameError === "available"
                  ? t("Username not available")
                  : usernameError === "length"
                    ? t("Username must be 3-25 characters")
                    : ""
              }
              onChange={(ref) => handleUpdateData({username: ref.target.value})}
            />
            {!user?.isAnonymous && (
              <Input
                label="Email"
                labelClassName="text-primary-500 dark:text-primary-200 text-base md:text-lg"
                type="text"
                className="h-11 md:h-12 text-base md:text-lg min-w-0 dark:text-slate-400"
                containerClassName="flex-1"
                data-label="Email"
                disabled
                value={localData?.email ?? ""}
              />
            )}
            <div className="flex gap-3 md:gap-6 mt-2">
              <LanguageDropdown />
              <ThemeSelector />
            </div>
            {!user?.isAnonymous && (
              <Switch
                disabled={loading}
                checked={localData?.userPreferences?.allowEmailContact || false}
                label={t("Allow contact by email")}
                containerClassName="flex items-center justify-between gap-3 md:gap-6"
                onChange={(checked) =>
                  handleUpdateData({
                    userPreferences: {
                      allowEmailContact: checked,
                      lastFeedbackRequest: Timestamp.now()
                    }
                  })
                }
              />
            )}
            {usernameError === "save" && (
              <p role="alert">{t("Could not save your changes. Try again.")}</p>
            )}
            <Button
              className="min-h-12 p-1 md:p-2 text-lg md:text-2xl font-semibold w-full mt-2"
              type="submit"
              loading={loading}
              loadingText={t("Saving...")}
            >
              {t("Save")}
            </Button>
          </form>
        </DialogPanel>
      </div>
    </Dialog>
  );
};
