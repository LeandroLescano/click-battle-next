import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
  Textarea
} from "@headlessui/react";
import React, {useState} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {Button} from "components-new/Button";
import {useAuth} from "contexts/AuthContext";
import {BrokenHearth} from "icons/BrokenHearth";
import {MAX_MESSAGE_LENGTH} from "lib/feedback";
import {sendFeedback} from "services/sendFeedback";

import {ContactModalProps} from "./types";

export const ContactModal = ({
  show,
  onClose,
  title,
  text
}: ContactModalProps) => {
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const {t} = useTranslation();
  const {user} = useAuth();

  const handleOnClose = () => {
    if (loading) return;
    setFailed(false);
    setMessage("");
    onClose();
  };

  const sendEmail = async () => {
    if (loading || !message.trim()) return;
    setLoading(true);
    setFailed(false);
    const sent =
      user?.email &&
      (await sendFeedback(user, message.trim()).catch(() => false));
    setLoading(false);
    if (!sent) {
      setFailed(true);
      return;
    }
    handleOnClose();
    void Swal.fire({
      icon: "success",
      title: t("Thanks for your time!"),
      toast: true,
      position: "bottom",
      timer: 2500,
      showConfirmButton: false,
      showCloseButton: true
    });
  };

  const handleChangeMessage = (
    event: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    setFailed(false);
    setMessage(event.target.value);
  };

  return (
    <Dialog
      open={show}
      className="relative z-10 focus:outline-none"
      onClose={handleOnClose}
    >
      <DialogBackdrop className="fixed inset-0 bg-black/30 backdrop-blur-sm" />
      <div className="fixed inset-0 flex items-start overflow-y-auto overscroll-contain justify-center dark:text-white">
        <DialogPanel className="my-auto min-w-0 flex items-center content-center rounded-md mx-3 sm:mx-0 p-4 sm:p-10 bg-primary-50 dark:bg-primary-600">
          <div className="min-w-0 sm:px-4 flex flex-col gap-3 md:gap-6 max-w-md items-center">
            {title && <BrokenHearth />}
            <DialogTitle
              as="h2"
              className="text-4xl md:text-5xl text-center font-extrabold text-primary-700 dark:text-primary-200"
            >
              {title ?? t("Comments")}
            </DialogTitle>
            <h3 className="md:text-2xl text-center font-semibold text-primary-700 dark:text-primary-200">
              {text ??
                t(
                  "Leave us your suggestions or impressions about your experience or what you want to share."
                )}
            </h3>
            <Textarea
              id="message"
              aria-label={t("Comments")}
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={loading}
              value={message}
              onChange={handleChangeMessage}
              className="w-full rounded-lg border dark:border-white/60 bg-primary-50 dark:bg-primary-700 py-1.5 px-6 text-base text-slate-500 dark:text-white"
              placeholder={t("Comments")}
              rows={3}
            />
            {failed && (
              <p role="alert" className="text-sm font-semibold">
                {t("Oops, we have a problem sending your feedback")}
              </p>
            )}
            <Button
              className="p-1 md:p-2 text-primary-500 md:text-2xl font-semibold w-full mt-2"
              disabled={!message.trim()}
              loading={loading}
              loadingText={t("Sending message...")}
              onClick={sendEmail}
            >
              {t("Send message")}
            </Button>
            <button
              type="button"
              disabled={loading}
              className="underline p-2"
              onClick={handleOnClose}
            >
              {t("Cancel")}
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
};
