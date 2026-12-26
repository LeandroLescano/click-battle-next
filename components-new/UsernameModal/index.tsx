"use client";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle
} from "@headlessui/react";
import {useTranslation} from "react-i18next";

import {EntryOptions} from "components-new/LoginModal/EntryOptions";
import {useAuth} from "contexts/AuthContext";

export const UsernameModal = () => {
  const {user, gameUser, signOut, loading} = useAuth();
  const {t} = useTranslation();
  return (
    <Dialog
      open={
        !loading && Boolean(user && !user.isAnonymous && !gameUser?.username)
      }
      className="relative z-20 focus:outline-none"
      onClose={signOut}
    >
      <DialogBackdrop className="fixed inset-0 bg-black/30 backdrop-blur-sm" />
      <div className="fixed inset-0 flex items-start justify-center overflow-y-auto p-3 dark:text-white">
        <DialogPanel className="my-auto min-w-0 w-full max-w-sm rounded-xl p-5 bg-primary-50 text-primary-700 dark:bg-primary-600 dark:text-white">
          <DialogTitle as="h2" className="mb-4 text-center text-2xl font-bold">
            {t("Enter your username")}
          </DialogTitle>
          <EntryOptions entry="profile" onCancel={signOut} />
        </DialogPanel>
      </div>
    </Dialog>
  );
};
