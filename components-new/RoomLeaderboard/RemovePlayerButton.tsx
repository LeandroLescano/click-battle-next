import {useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {Button} from "components-new/Button";

export type PlayerRemoval = {
  playerName: string;
  onConfirm: () => Promise<void>;
};

// The row is keyed by the player's ID. A departed player, a new room or
// a loss of host permissions must invalidate the open confirmation.
export function RemovePlayerButton({playerName, onConfirm}: PlayerRemoval) {
  const {t} = useTranslation();
  const prompt = useRef<HTMLElement | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(
    () => () => {
      const current = prompt.current;
      prompt.current = null;
      if (current && Swal.getPopup() === current) Swal.close();
    },
    [playerName]
  );

  const ask = async () => {
    if (saving || prompt.current) return;
    const answer = Swal.fire({
      titleText: t("Remove this player?"),
      text: playerName,
      showCancelButton: true,
      buttonsStyling: false,
      customClass: {
        popup:
          "!rounded-xl !bg-primary-50 dark:!bg-primary-700 !text-primary-700 dark:!text-primary-50",
        title: "!text-2xl !leading-tight",
        htmlContainer: "!text-xl !font-semibold break-words",
        actions: "!mt-3 gap-3 px-3",
        cancelButton:
          "min-h-12 rounded-md border-2 border-primary-300 px-4 text-lg font-semibold text-primary-700 dark:text-primary-50 focus-visible:outline focus-visible:outline-offset-2",
        confirmButton:
          "min-h-12 rounded-md bg-red-700 px-4 text-lg font-semibold text-white hover:bg-red-800 focus-visible:outline focus-visible:outline-offset-2"
      },
      cancelButtonText: t("Cancel"),
      confirmButtonText: t("Kick"),
      focusCancel: true,
      reverseButtons: true
    });
    const popup = Swal.getPopup();
    if (!popup) return;
    prompt.current = popup;
    const result = await answer;
    if (prompt.current !== popup) return;
    prompt.current = null;
    if (!result.isConfirmed) return;
    setSaving(true);
    try {
      await onConfirm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outlined"
      className="min-h-11 min-w-11 shrink-0 px-2 text-base md:text-2xl"
      aria-label={t("Kick player", {name: playerName})}
      disabled={saving}
      onClick={() => void ask()}
    >
      <span className="text-primary-500 dark:text-primary-200">
        {t("Kick")}
      </span>
    </Button>
  );
}
