import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle
} from "@headlessui/react";
import {useEffect, useRef, useState} from "react";
import {Trans, useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {Button} from "components-new/Button";
import {RatingStars} from "components-new/RatingStars";
import {useAuth} from "contexts/AuthContext";
import {updateUser} from "services/user";

import {FeedbackModalProps} from "./types";

export const FeedbackModal = ({
  show,
  onClose,
  onRequestContact
}: FeedbackModalProps) => {
  const [rating, setRating] = useState(0);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const {t} = useTranslation();
  const {gameUser} = useAuth();

  const version = useRef(0);
  useEffect(
    () => () => {
      version.current++;
    },
    []
  );
  const close = () => {
    version.current++;
    setSaving(false);
    setRating(0);
    setFailed(false);
    onClose();
  };

  const sendRating = async () => {
    if (saving || !rating) return;
    if (!gameUser?.key) {
      setFailed(true);
      return;
    }
    const request = ++version.current;
    setSaving(true);
    setFailed(false);
    try {
      await updateUser(gameUser.key, {rating});
    } catch {
      if (version.current === request) setFailed(true);
      return;
    } finally {
      if (version.current === request) setSaving(false);
    }
    if (version.current !== request) return;
    close();
    if (rating < 3) {
      onRequestContact({
        title: t("We are sorry to hear that your experience was not the best"),
        text: t(
          "Tell us what we can improve. Your opinion will help us to offer you a better service."
        )
      });
    } else {
      void Swal.fire({
        icon: "success",
        title: t("Thanks for your time!"),
        toast: true,
        position: "bottom",
        timerProgressBar: true,
        timer: 2500,
        showConfirmButton: false,
        showCloseButton: true
      });
    }
  };
  return (
    <Dialog
      open={show}
      className="relative z-30 focus:outline-none"
      onClose={close}
    >
      <DialogBackdrop className="fixed inset-0 bg-black/40 backdrop-blur-sm" />
      <div className="fixed inset-0 flex items-start overflow-y-auto overscroll-contain justify-center p-3 dark:text-white">
        <DialogPanel className="my-auto w-full max-w-md min-w-0 p-4 sm:p-8 flex flex-col items-stretch gap-4 rounded-xl bg-primary-50 dark:bg-primary-600 text-primary-700 dark:text-primary-100">
          <DialogTitle
            as="h2"
            className="text-3xl md:text-5xl text-center font-extrabold"
          >
            {t("Feedback")}
          </DialogTitle>
          <p className="md:text-xl text-center font-semibold">
            <Trans
              i18nKey="rateUs"
              components={{1: <br key="rate-us-break" />}}
            />
          </p>
          <RatingStars value={rating} onSelect={setRating} disabled={saving} />
          {failed && (
            <p role="alert" className="text-center">
              {t("Could not save your rating. Try again.")}
            </p>
          )}
          <Button
            className="p-2 text-sm md:text-2xl font-semibold w-full"
            disabled={!rating || saving}
            onClick={sendRating}
            loading={saving}
            loadingText={t("Sending feedback...")}
          >
            {t("Send feedback")}
          </Button>
          <button type="button" className="underline p-2" onClick={close}>
            {saving ? t("Close") : t("Cancel")}
          </button>
        </DialogPanel>
      </div>
    </Dialog>
  );
};
