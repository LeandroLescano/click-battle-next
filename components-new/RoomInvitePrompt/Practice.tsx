import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle
} from "@headlessui/react";
import {useEffect, useLayoutEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";

import {
  DEFAULT_REACTION_WINDOW_MS,
  MAX_REACTION_DELAY_MS,
  MIN_REACTION_DELAY_MS
} from "lib/game/reactionBattle";
import {trackEvent} from "services/analytics";

const attempts = 3;
type Outcome = number | "early" | "miss";
type Phase = "idle" | "waiting" | "signal" | "paused" | "feedback";

export function Practice({onClose}: {onClose: VoidFunction}) {
  const {t} = useTranslation();
  const [phase, setPhase] = useState<Phase>("idle");
  const [results, setResults] = useState<Outcome[]>([]);
  const start = useRef<number | null>(null);
  const active = useRef(false);
  const pointerResponded = useRef(false);
  const complete = results.length === attempts;

  function begin() {
    if (active.current || document.hidden) return;
    if (complete) setResults([]);
    if (complete || (!results.length && phase !== "paused"))
      trackEvent("reaction_practice", {outcome: "started"});
    active.current = true;
    start.current = null;
    setPhase("waiting");
  }

  function finish(result: Outcome) {
    if (!active.current) return;
    active.current = false;
    setResults((prev) => [...prev, result]);
    setPhase("feedback");
    if (results.length + 1 === attempts)
      trackEvent("reaction_practice", {outcome: "completed"});
  }

  function respond() {
    if (start.current === null) {
      finish("early");
      return;
    }
    const elapsed = performance.now() - start.current;
    finish(
      elapsed <= DEFAULT_REACTION_WINDOW_MS ? Math.round(elapsed) : "miss"
    );
  }

  useEffect(() => {
    const pause = () => {
      if (document.hidden && active.current) {
        active.current = false;
        setPhase("paused");
      }
    };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);

  useLayoutEffect(() => {
    if (phase === "feedback") {
      // Avoid using the key-up or click from a tap to start the next try.
      const unlock = setTimeout(() => setPhase("idle"), 500);
      return () => clearTimeout(unlock);
    }
    if (phase === "waiting") {
      const delay =
        MIN_REACTION_DELAY_MS +
        Math.random() * (MAX_REACTION_DELAY_MS - MIN_REACTION_DELAY_MS);
      const timer = setTimeout(() => {
        if (active.current) setPhase("signal");
      }, delay);
      return () => clearTimeout(timer);
    }
    if (phase !== "signal") return;
    // Measure from the rendered target, not from the scheduled timeout.
    start.current = performance.now();
    const timeout = setTimeout(
      () => finish("miss"),
      DEFAULT_REACTION_WINDOW_MS
    );
    return () => clearTimeout(timeout);
  }, [phase]);

  const format = (value: Outcome) =>
    typeof value === "number"
      ? t("Reaction time n ms", {ms: value})
      : value === "early"
        ? t("Too soon")
        : t("Missed");
  const label =
    phase === "feedback"
      ? format(results[results.length - 1])
      : phase === "waiting"
        ? t("Wait…")
        : phase === "signal"
          ? t("GO!")
          : complete
            ? t("Practice again")
            : results.length
              ? t("Next signal")
              : t("Start practice");
  const acting = phase === "signal" || phase === "waiting";
  return (
    <Dialog className="relative z-20" onClose={onClose} open>
      <DialogBackdrop className="fixed inset-0 bg-black/55 backdrop-blur-sm" />
      <div className="fixed inset-0 flex items-start justify-center overflow-y-auto overscroll-contain p-3">
        <DialogPanel className="my-auto practice-panel w-full max-w-md rounded-2xl border border-primary-300 bg-primary-50 p-4 text-primary-700 shadow-2xl dark:border-primary-200 dark:bg-primary-700 dark:text-primary-100 sm:p-6">
          <div className="practice-instructions">
            <DialogTitle
              as="h2"
              className="text-3xl font-extrabold leading-tight"
            >
              {t("Reaction practice")}
            </DialogTitle>
            <p className="mt-1 font-semibold leading-tight">
              {t(
                "Tap once at each GO. Three tries, no ranking. Practice stops when a rival joins."
              )}
            </p>
          </div>
          <ol
            className="grid grid-cols-3 gap-2"
            aria-label={t("Practice attempts")}
            aria-live="polite"
          >
            {Array.from({length: attempts}, (_, i) => (
              <li
                className="grid min-h-16 min-w-0 place-items-center rounded-lg bg-primary-100 p-1 text-center font-bold leading-tight dark:bg-primary-600"
                key={i}
              >
                <span className="text-sm">{i + 1}</span>
                <span>
                  {results[i] === undefined ? "—" : format(results[i])}
                </span>
              </li>
            ))}
          </ol>
          <button
            type="button"
            data-autofocus
            data-testid="practice-target"
            data-phase={phase}
            className={
              "practice-target select-none touch-manipulation rounded-xl border-2 border-primary-400 p-3 text-center font-extrabold leading-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 " +
              (phase === "signal"
                ? "bg-primary-600 text-primary-50 dark:bg-primary-100 dark:text-primary-700"
                : "bg-primary-200 text-primary-700 dark:bg-primary-700 dark:text-primary-50")
            }
            aria-disabled={phase === "feedback"}
            aria-live="assertive"
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                if (e.repeat) return;
                if (acting) respond();
                else if (phase !== "feedback") begin();
              }
            }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              pointerResponded.current = acting;
              if (acting) {
                e.preventDefault();
                respond();
              }
            }}
            onClick={(e) => {
              if (
                phase === "feedback" ||
                (e.detail > 0 && pointerResponded.current)
              )
                return;
              if (!acting) begin();
              else if (e.detail === 0) respond();
            }}
          >
            {label}
          </button>
          <div className="practice-close text-center">
            {phase === "paused" && (
              <p role="status">
                {t("Practice paused. Try that signal again.")}
              </p>
            )}
            <button
              type="button"
              className="min-h-11 px-5 text-lg font-bold underline underline-offset-4"
              onClick={onClose}
            >
              {t("Close")}
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
