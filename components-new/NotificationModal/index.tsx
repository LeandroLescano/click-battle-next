import {
  Description,
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle
} from "@headlessui/react";
import React from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {Prohibited} from "icons/Prohibited";
import {Warning} from "icons/Warning";

import {NotificationModalProps} from "./types";

export const NotificationModal = ({
  show,
  onClose,
  type
}: NotificationModalProps) => {
  const {t} = useTranslation();

  const TYPE_CONTENTS = {
    otherTab: {
      title: t("Room open in another tab"),
      text: t("Keep playing there. To switch tabs, leave the room first."),
      icon: Warning
    },
    kickedOut: {
      title: t("Disconnected"),
      text: t(
        "You have been removed by the host. You can try to join again or create a new room."
      ),
      icon: Prohibited
    },
    hacks: {
      title: t("Clicks too close together"),
      text: t(
        "You left the room because the clicks came too quickly. You can play again."
      ),
      icon: Warning
    },
    fullRoom: {
      title: t("Room is full"),
      text: t(
        "The room is full. You can try to join another room or create a new one."
      ),
      icon: Prohibited
    }
  };

  const Icon = TYPE_CONTENTS[type].icon;

  return (
    <Dialog
      open={show}
      className="fixed inset-0 z-50 focus:outline-none"
      onClose={onClose}
    >
      <DialogBackdrop className="fixed inset-0 bg-black/30 backdrop-blur-sm" />
      <div className="fixed inset-0 flex w-screen items-center justify-center dark:text-white">
        <DialogPanel className="flex items-start rounded-md max-w-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto mx-3 sm:mx-0 px-7 py-6 md:py-10 md:px-20 bg-primary-50 dark:bg-primary-600">
          <div className="flex flex-col items-center gap-5 md:gap-8">
            <div className="flex flex-col items-center gap-4">
              <span
                aria-hidden="true"
                className="[@media(max-height:459px)]:hidden"
              >
                <Icon />
              </span>
              <DialogTitle
                as="h2"
                className="text-3xl md:text-5xl text-center font-extrabold text-primary-700 dark:text-primary-200"
              >
                {TYPE_CONTENTS[type].title}
              </DialogTitle>
            </div>
            {TYPE_CONTENTS[type].text && (
              <Description
                as="p"
                className="text-xl md:text-3xl text-center font-semibold text-primary-700 dark:text-primary-200"
              >
                {TYPE_CONTENTS[type].text}
              </Description>
            )}

            <Button
              className="min-h-12 p-2 md:p-3 flex justify-center items-center w-full text-xl md:text-2xl"
              onClick={onClose}
            >
              {t("Accept")}
            </Button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
};
