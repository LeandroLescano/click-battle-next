import {useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";

import type {Game} from "interfaces";
import {createQrInvitationUrl} from "lib/game/invitation";
import {trackEvent} from "services/analytics";

type Encoder = typeof import("qrcode.react").QRCodeCanvas;

export function InvitationCode({game}: {game: Game}) {
  const {t} = useTranslation();
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState<{Canvas: Encoder; value: string}>();
  const recorded = useRef(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const withPassword = Boolean(game.settings.password);
  const mode = game.gameMode ?? "classic-speed";

  useEffect(() => {
    let active = true;
    void import("qrcode.react")
      .then(({QRCodeCanvas}) => {
        if (!active) return;
        setCode({
          Canvas: QRCodeCanvas,
          value: createQrInvitationUrl(window.location)
        });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  // A request to open the pane can be cancelled before the code is drawn.
  useEffect(() => {
    if (recorded.current || (!code && !failed)) return;
    if (code && !failed && !canvas.current?.getContext("2d")) {
      setFailed(true);
      return;
    }
    recorded.current = true;
    trackEvent("invite_result", {
      method: "qr",
      outcome: failed ? "failed" : "shown",
      withPassword,
      gameMode: mode
    });
  }, [code, failed, withPassword, mode]);

  if (failed)
    return (
      <div className="text-center">
        <p role="alert">{t("Could not load the QR code.")}</p>
        <button
          type="button"
          className="min-h-11 font-bold underline"
          onClick={() => {
            recorded.current = false;
            setFailed(false);
            setCode(undefined);
            retry((n) => n + 1);
          }}
        >
          {t("Try again")}
        </button>
      </div>
    );
  return (
    <div className="mx-auto flex aspect-square w-[216px] max-w-full items-center justify-center rounded-lg bg-white text-primary-700">
      {code ? (
        <code.Canvas
          ref={canvas}
          aria-label={t("QR code for this room")}
          value={code.value}
          level="M"
          marginSize={4}
          size={216}
          style={{width: "100%", height: "auto"}}
        />
      ) : (
        <p role="status">{t("Loading...")}</p>
      )}
    </div>
  );
}
