import {TFunction} from "i18next";
import Swal from "sweetalert2";

import {createInvitationUrl} from "lib/game/invitation";
import {trackEvent} from "services/analytics";

export const handleInvite = async (
  isMobile: boolean,
  t: TFunction,
  password?: string | null,
  now?: number
) => {
  const link = createInvitationUrl(window.location, password, now);

  const data: ShareData = {
    title: "Click Battle",
    text: t("inviteText", {link})
  };

  const record = (method: string, outcome: string) =>
    trackEvent("invite_result", {
      method,
      outcome,
      withPassword: Boolean(password)
    });
  if (isMobile && navigator.share) {
    try {
      if (!navigator.canShare || navigator.canShare(data)) {
        await navigator.share(data);
        record("share", "success");
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        record("share", "cancel");
        return;
      }
    }
  }

  try {
    await navigator.clipboard.writeText(link);
  } catch {
    record("manual", "offered");
    await Swal.fire({
      title: t("Copy the invitation link"),
      input: "text",
      inputValue: link,
      inputAttributes: {"aria-label": t("Invitation link"), readonly: "true"},
      didOpen: () => Swal.getInput()?.select()
    });
    return;
  }

  record("clipboard", "success");
  void Swal.fire({
    toast: true,
    title: t("Link copied to clipboard!"),
    position: "bottom-left",
    showConfirmButton: false,
    timer: 1500,
    timerProgressBar: true
  });
};
