import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle
} from "@headlessui/react";
import {useRouter} from "next/navigation";
import {useTranslation} from "react-i18next";

import {useAuth} from "contexts/AuthContext";

import {EntryOptions} from "./EntryOptions";
import type {LoginModalProps} from "./types";

export const LoginModal = ({
  allowAnonymous = true,
  show,
  onClose
}: LoginModalProps) => {
  const router = useRouter();
  const {user, gameUser} = useAuth();
  const {t} = useTranslation();
  const exit = () => {
    if (onClose) onClose();
    else if (allowAnonymous) router.replace("/");
  };
  const open = allowAnonymous
    ? !user || (user.isAnonymous && !gameUser?.username)
    : Boolean(show && (!user || user.isAnonymous));
  return (
    <Dialog
      open={open}
      onClose={exit}
      className="relative z-20 focus:outline-none"
    >
      <DialogBackdrop className="fixed inset-0 bg-black/30 backdrop-blur-sm" />
      <div className="fixed inset-0 flex items-start justify-center overflow-y-auto overscroll-contain p-3">
        <DialogPanel className="my-auto w-full max-w-sm min-w-0 rounded-xl bg-primary-50 p-5 text-primary-700 dark:bg-primary-600 dark:text-white sm:p-7">
          <DialogTitle as="h2" className="mb-4 text-center text-3xl font-bold">
            {allowAnonymous ? t("Play as a guest") : t("Login with")}
          </DialogTitle>
          <EntryOptions entry={allowAnonymous ? "room" : "account"} />
          <button
            type="button"
            className="mt-3 min-h-10 w-full text-center text-lg font-bold underline underline-offset-4"
            onClick={exit}
          >
            {allowAnonymous ? t("Back to home") : t("Cancel")}
          </button>
        </DialogPanel>
      </div>
    </Dialog>
  );
};
