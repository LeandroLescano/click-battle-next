"use client";

import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle
} from "@headlessui/react";
import React, {useState} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {Button} from "components-new/Button";
import {Input} from "components-new/Input";
import {useAuth} from "contexts/AuthContext";
import {isUsernameAvailable} from "services/user";

export const UsernameModal = () => {
  const [name, setName] = useState("");
  const [loginError, setLoginError] = useState(false);
  const [loading, setLoading] = useState(false);
  const {
    user,
    gameUser,
    createUsername,
    signOut,
    loading: loadingAuth
  } = useAuth();
  const {t} = useTranslation();

  const handleChange = (name: string) => {
    if (name.length <= 25) {
      setLoginError(false);
      setName(name);
    }
  };

  const handleCreateUsername = async (
    e?: React.MouseEvent<HTMLButtonElement, MouseEvent>
  ) => {
    e?.preventDefault();
    const trimmedName = name.trim();
    if (!loading && trimmedName.length >= 3) {
      setLoginError(false);
      try {
        setLoading(true);
        if (await isUsernameAvailable(trimmedName)) {
          if (!(await createUsername(trimmedName, user?.isAnonymous ?? true))) {
            setLoginError(true);
            return;
          }
          setName("");
        } else {
          Swal.fire({
            title: t("Username not available"),
            icon: "error",
            toast: true,
            position: "bottom-right",
            timer: 2000,
            timerProgressBar: true,
            showConfirmButton: false
          });
        }
      } catch {
        setLoginError(true);
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <Dialog
      open={
        !loadingAuth && !!(user && !user.isAnonymous && !gameUser?.username)
      }
      className="relative z-10 focus:outline-none"
      onClose={signOut}
    >
      <DialogBackdrop className="fixed inset-0 bg-black/30 backdrop-blur-sm" />
      <div className="fixed inset-0 flex items-start overflow-y-auto justify-center dark:text-white">
        <DialogPanel className="my-auto min-w-0 flex items-center content-center rounded-md py-4 px-6 bg-primary-50 dark:bg-primary-600">
          <div className="flex flex-col items-center gap-3">
            <DialogTitle as="h2" className="text-2xl font-bold">
              {t("Enter your username")}
            </DialogTitle>
            <Input
              type="text"
              className="form-name"
              label={t("Username")}
              labelClassName="sr-only"
              disabled={loading}
              data-label="username"
              value={name}
              placeholder={t("Username")}
              onChange={(e) => handleChange(e.target.value)}
              description={t("Username must be 3-25 characters")}
              descriptionClassName="text-center"
              onKeyUp={(e) => e.key === "Enter" && handleCreateUsername()}
            />
            {loginError && (
              <p role="alert" className="text-sm font-medium">
                {t("Couldn't sign in. Please try again.")}
              </p>
            )}
            <div className="flex gap-4 items-center">
              <Button className="py-2 px-3 mb-3" onClick={signOut}>
                {t("Cancel")}
              </Button>
              <Button
                disabled={name.trim().length < 3 || name.trim().length > 25}
                className="py-2 px-3 mb-3 flex justify-center items-center"
                onClick={handleCreateUsername}
                type="submit"
                loading={loading}
              >
                {t("Choose")}
              </Button>
            </div>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
};
