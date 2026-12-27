import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle
} from "@headlessui/react";
import {useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {Game} from "interfaces";
import {getGameModeLabel} from "lib/game/gameModes";

import {InvitationCode} from "./InvitationCode";
import {Practice} from "./Practice";
import "./styles.scss";

type Props = {
  game: Game;
  isHost: boolean;
  onInvite: () => void;
  onOpenSettings: () => void;
};

export const RoomInvitePrompt = ({
  game,
  isHost,
  onInvite,
  onOpenSettings
}: Props) => {
  const {t} = useTranslation();
  const [view, setView] = useState<"prompt" | "qr" | "practice" | null>(
    "prompt"
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const waiting =
    isHost && game.status === "lobby" && game.listUsers.length < 2;
  const qr = view === "qr";
  const practicing = view === "practice";
  const dismiss = () => setView(null);
  const share = () => {
    dismiss();
    onInvite();
  };
  useEffect(() => {
    if (!waiting && (qr || practicing)) setView(null);
    if (waiting && view) heading.current?.focus({preventScroll: true});
  }, [waiting, view, qr, practicing]);

  return (
    <>
      <div className="z-10 flex shrink-0 flex-wrap justify-center gap-2 self-center md:self-end">
        <Button
          variant="outlined"
          className="room-invite min-h-11 text-xl md:text-2xl py-0.5 px-3 md:py-1 md:px-6"
          onClick={onInvite}
        >
          {t("Invite friends")}
        </Button>
        {waiting && (
          <Button
            variant="outlined"
            aria-label={t("Show QR code")}
            onClick={() => setView("qr")}
            className="room-invite min-w-12 px-3 text-xl md:text-2xl"
          >
            QR
          </Button>
        )}
        {waiting && (
          <Button
            variant="outlined"
            className="room-invite min-h-11 px-3 text-lg md:text-xl"
            onClick={() => setView("practice")}
          >
            {t("Practice")}
          </Button>
        )}
      </div>
      {waiting && practicing && <Practice onClose={dismiss} />}
      <Dialog
        className="relative z-20"
        onClose={dismiss}
        open={waiting && !practicing && view !== null}
      >
        <DialogBackdrop className="fixed inset-0 bg-black/55 backdrop-blur-sm" />
        <div className="fixed inset-0 flex items-start justify-center overflow-y-auto overscroll-contain p-3">
          <DialogPanel
            className={
              "my-auto invite-panel rounded-2xl border border-primary-300 bg-primary-50 p-4 text-primary-700 shadow-2xl dark:border-primary-200 dark:bg-primary-700 dark:text-primary-100 sm:p-6 " +
              (qr ? "has-code text-center" : "")
            }
            data-testid="room-invite-prompt"
          >
            <div>
              {!qr && (
                <p className="text-sm font-bold uppercase tracking-[0.12em] text-primary-500 dark:text-primary-200">
                  {t("Room lobby")}
                </p>
              )}
              <DialogTitle
                as="h1"
                ref={heading}
                tabIndex={-1}
                data-autofocus
                className="text-3xl font-extrabold focus:outline-none md:text-4xl"
              >
                {qr ? t("Scan to join") : t("Invite a friend to start")}
              </DialogTitle>
              <p className="mt-1 text-base font-semibold text-primary-500 dark:text-primary-200 md:text-xl">
                {qr
                  ? game.settings.password
                    ? t("Scan with your camera, then enter the room password.")
                    : t("Point your camera at the code to enter this room.")
                  : t("You need one more player to start.")}
              </p>
            </div>
            {qr ? (
              <div className="invite-code">
                {waiting && <InvitationCode game={game} />}
              </div>
            ) : (
              <div className="rounded-xl bg-primary-100 p-3 dark:bg-primary-600 md:p-4">
                <p className="break-words text-xl font-extrabold md:text-2xl">
                  {game.roomName}
                </p>
                <p className="mt-1 text-sm font-semibold text-primary-500 dark:text-primary-200 md:text-base">
                  {getGameModeLabel(t, game.gameMode)} ·{" "}
                  {t("Players connected", {
                    count: game.listUsers.length,
                    max: game.settings.maxUsers
                  })}
                </p>
              </div>
            )}
            <div className={"invite-actions flex flex-col gap-2"}>
              {game.settings.password && (
                <p className="mb-1 text-center text-sm font-semibold">
                  {t("The link skips the password for 5 minutes.")}
                </p>
              )}
              <Button
                className="ml-1 min-h-11 px-3 py-1.5 text-xl md:text-2xl"
                onClick={share}
              >
                {qr ? t("Share a link") : t("Invite friends")}
              </Button>
              {qr ? (
                <Button
                  variant="outlined"
                  className="min-h-10 px-2 font-bold text-lg"
                  onClick={() => setView("prompt")}
                >
                  {t("Back to invitation")}
                </Button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outlined"
                    className="min-h-11 px-2 py-1 text-base md:text-xl"
                    onClick={() => setView("qr")}
                  >
                    {t("Show QR code")}
                  </Button>
                  <Button
                    variant="outlined"
                    className="min-h-11 px-2 py-1 text-base md:text-xl"
                    onClick={() => {
                      dismiss();
                      onOpenSettings();
                    }}
                  >
                    {t("Room settings")}
                  </Button>
                </div>
              )}
              <button
                className="min-h-11 self-center text-base font-semibold text-primary-500 underline underline-offset-4 dark:text-primary-200"
                onClick={dismiss}
                type="button"
              >
                {t("Continue waiting")}
              </button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>
    </>
  );
};
