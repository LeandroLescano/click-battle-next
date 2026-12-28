import {useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";

import {clickChallengeUrl} from "lib/click-speed-test/challenge";
import {trackEvent} from "services/analytics";

type Props = {
  clicks: number;
  cps: number;
  locked: boolean;
};

export function ShareScore({clicks, cps, locked}: Props) {
  const {t} = useTranslation();
  const active = useRef(false);
  const focusAtRequest = useRef<Element | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"ready" | "busy" | "copied" | "manual">(
    "ready"
  );
  useEffect(() => {
    if (
      status === "manual" &&
      document.activeElement === focusAtRequest.current
    ) {
      field.current?.focus();
    }
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("ready"), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  // This panel only mounts after a completed round in the browser.
  const url = clickChallengeUrl(window.location.origin, clicks);
  if (!url) return null;
  const native = typeof navigator.share === "function";
  const share = async () => {
    if (locked || active.current) return;
    active.current = true;
    // WebKit can leave focus on the result panel for a pointer tap.
    // Only focus the manual link if the visitor hasn't moved on.
    focusAtRequest.current = document.activeElement;
    setStatus("busy");
    const method = native ? "native" : "copy";
    const report = (outcome: string) =>
      trackEvent("click_speed_test_share", {method, outcome});
    try {
      if (native) {
        await navigator.share({
          title: "Click Battle",
          text: t("I got {{cps}} CPS in 5 seconds. Try my challenge!", {
            cps: cps.toFixed(1)
          }),
          url
        });
        // A resolved share sheet does not confirm delivery.
        setStatus("ready");
        report("returned");
      } else {
        await navigator.clipboard.writeText(url);
        setStatus("copied");
        report("copied");
      }
    } catch (error) {
      if (native && error instanceof Error && error.name === "AbortError") {
        setStatus("ready");
        report("cancel");
      } else {
        setStatus("manual");
        report("fallback");
      }
    } finally {
      active.current = false;
    }
  };
  return (
    <div className="cst-share">
      <button
        type="button"
        disabled={locked}
        aria-disabled={status === "busy" || undefined}
        data-testid="click-speed-test-share"
        onClick={share}
        onKeyDown={(event) => {
          if (event.repeat && (event.key === "Enter" || event.key === " "))
            event.preventDefault();
        }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path
            d={
              status === "copied"
                ? "M4 13l5 5L20 6"
                : "M12 15V3M7 8l5-5 5 5M4 13v8h16v-8"
            }
          />
        </svg>
        <span aria-live="polite">
          {native
            ? t("Share my challenge")
            : status === "copied"
              ? t("Challenge link copied")
              : t("Copy challenge link")}
        </span>
      </button>
      <div role="status">
        {status === "manual" && (
          <label>
            {t("Select and copy the link")}
            <input
              ref={field}
              value={url}
              readOnly
              dir="ltr"
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.currentTarget.select()}
            />
          </label>
        )}
      </div>
    </div>
  );
}
