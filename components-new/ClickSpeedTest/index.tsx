"use client";

import Link from "next/link";
import {useCallback, useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {ButtonLink} from "components-new/Button/ButtonLink";
import {BrandTitle} from "components-new/Header/BrandTitle";
import {LanguageDropdown} from "components-new/LanguageDropdown";
import {readClickTarget} from "lib/click-speed-test/challenge";
import {
  buildClickSpeedTestResult,
  CLICK_SPEED_TEST_DURATION_SECONDS,
  TEST_DURATION_MS as DURATION_MS,
  remainingTestMs
} from "lib/click-speed-test/session";
import {trackEvent} from "services/analytics";

import {ShareScore} from "./ShareScore";

import "./styles.scss";

const COUNTDOWN_SECONDS = 3;

export const ClickSpeedTest = () => {
  const {t} = useTranslation();
  const [target, setTarget] = useState<number | null>(null);
  const [clicks, setClicks] = useState(0);
  const [remainingMs, setRemainingMs] = useState(DURATION_MS);
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const stageRef = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<"countdown" | "locked" | null>(null);
  const preparationDeadlineRef = useRef<number | null>(null);
  const [phase, setPhase] = useState<
    "ready" | "countdown" | "running" | "locked" | "complete" | "interrupted"
  >("ready");
  const clicksRef = useRef(0);
  const deadlineRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    // Take the target only once. A jump to the instructions must not
    // replace a challenge, especially in the middle of a round.
    const score = readClickTarget(window.location.hash);
    setTarget(score);
    trackEvent("click_speed_test_view", {
      ...(score !== null ? {entry_point: "score_link"} : {}),
      duration_seconds: CLICK_SPEED_TEST_DURATION_SECONDS
    });
  }, []);

  const finishTest = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    deadlineRef.current = null;
    focusAfter.current = stageRef.current?.contains(document.activeElement)
      ? "locked"
      : null;
    const result = buildClickSpeedTestResult(clicksRef.current);
    setRemainingMs(0);
    setPhase("locked");
    trackEvent("click_speed_test_complete", result);
  }, []);

  // A partial attempt cannot be resumed as a full five-second test.
  const interrupt = useCallback(() => {
    const deadline = deadlineRef.current;
    if (deadline === null && preparationDeadlineRef.current === null) return;
    if (deadline !== null && performance.now() >= deadline) {
      finishTest();
      return;
    }
    preparationDeadlineRef.current = null;
    deadlineRef.current = null;
    finishedRef.current = true;
    clicksRef.current = 0;
    setClicks(0);
    setRemainingMs(DURATION_MS);
    setPhase("interrupted");
    trackEvent("click_speed_test_interrupted", {
      action: deadline === null ? "countdown" : "running"
    });
  }, [finishTest]);

  useEffect(() => {
    const checkVisibility = () => {
      if (document.hidden) interrupt();
    };
    document.addEventListener("visibilitychange", checkVisibility);
    window.addEventListener("pagehide", interrupt);
    return () => {
      document.removeEventListener("visibilitychange", checkVisibility);
      window.removeEventListener("pagehide", interrupt);
    };
  }, [interrupt]);

  // When React removes the focused pad or retry button, move to its
  // replacement. Don't take focus back if the visitor moved elsewhere.
  useEffect(() => {
    // A fast retry can be clicked before the previous result effect runs.
    // Only the render that owns this request can consume it.
    if (focusAfter.current !== phase) return;
    focusAfter.current = null;
    if (!document.hidden && document.activeElement === document.body) {
      stageRef.current
        ?.querySelector<HTMLElement>(".cst-pad, .cst-result")
        ?.focus({preventScroll: true});
    }
  }, [phase]);

  useEffect(() => {
    if (phase !== "running" || deadlineRef.current === null) return;
    const deadline = deadlineRef.current;
    const updateCountdown = () => {
      if (deadlineRef.current !== deadline) return;
      const left = remainingTestMs(deadline, performance.now());
      if (left === 0) finishTest();
      else setRemainingMs(left);
    };
    const timer = window.setInterval(updateCountdown, 100);
    const timeout = window.setTimeout(
      finishTest,
      remainingTestMs(deadline, performance.now())
    );
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(timeout);
    };
  }, [finishTest, phase]);

  useEffect(() => {
    if (phase !== "locked") return;
    // Preserve the safety window: final rapid taps must not trigger a retry.
    const resultTimer = window.setTimeout(() => setPhase("complete"), 600);
    return () => window.clearTimeout(resultTimer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "countdown" || preparationDeadlineRef.current === null)
      return;
    const preparationDeadline = preparationDeadlineRef.current;
    const beginRound = () => {
      if (preparationDeadlineRef.current !== preparationDeadline) return;
      if (document.hidden) return interrupt();
      preparationDeadlineRef.current = null;
      // Start a fresh deadline here: preparation never consumes playing time.
      deadlineRef.current = performance.now() + DURATION_MS;
      setCountdown(0);
      setPhase("running");
      trackEvent("click_speed_test_start", {
        duration_seconds: CLICK_SPEED_TEST_DURATION_SECONDS
      });
    };
    const timer = window.setInterval(() => {
      const seconds = Math.max(
        Math.ceil((preparationDeadline - performance.now()) / 1000),
        0
      );
      setCountdown(seconds);
      if (seconds === 0) beginRound();
    }, 100);
    const timeout = window.setTimeout(
      beginRound,
      Math.max(preparationDeadline - performance.now(), 0)
    );
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(timeout);
    };
  }, [phase, interrupt]);

  const startTest = () => {
    if (
      document.hidden ||
      preparationDeadlineRef.current !== null ||
      deadlineRef.current !== null
    )
      return;
    focusAfter.current =
      phase === "complete" && stageRef.current?.contains(document.activeElement)
        ? "countdown"
        : null;
    clicksRef.current = 0;
    preparationDeadlineRef.current =
      performance.now() + COUNTDOWN_SECONDS * 1000;
    finishedRef.current = false;
    setClicks(0);
    setRemainingMs(DURATION_MS);
    setCountdown(COUNTDOWN_SECONDS);
    setPhase("countdown");
  };

  const registerClick = () => {
    if (phase !== "running" || deadlineRef.current === null) return;
    if (document.hidden) return interrupt();
    if (remainingTestMs(deadlineRef.current, performance.now()) === 0) {
      finishTest();
      return;
    }
    clicksRef.current += 1;
    setClicks(clicksRef.current);
  };

  const result = buildClickSpeedTestResult(clicks);
  const isCountingDown = phase === "countdown";
  const isRunning = phase === "running";
  const isLocked = phase === "locked";
  const showResult = isLocked || phase === "complete";
  const comparison = () => {
    if (target === null) return t("5-second test");
    if (clicks === target) return t("You tied the score");
    return clicks > target ? t("You beat the score") : t("Below the target");
  };
  const timeLeft = (Math.ceil(remainingMs / 100) / 10).toFixed(1);

  return (
    <main className="cst">
      <div className="cst-shell">
        <header className="cst-header">
          <Link
            href="/"
            className="cst-brand text-primary-600 dark:text-primary-100"
          >
            <BrandTitle />
          </Link>
          <LanguageDropdown />
        </header>

        <div className="cst-layout">
          <section className="cst-intro">
            <h1>{t("5-Second Click Speed Test")}</h1>
          </section>

          <section
            className="cst-arena"
            data-phase={phase}
            data-urgent={isRunning && remainingMs <= 1000}
            aria-label={t("Click speed test")}
          >
            <div className="cst-arena-heading">
              <span className="cst-state" role="status">
                <span className="cst-state-dot" aria-hidden="true" />
                {showResult
                  ? t("Test complete")
                  : isCountingDown
                    ? t("Get ready")
                    : isRunning
                      ? t("In progress")
                      : phase === "interrupted"
                        ? t("Test interrupted")
                        : t("Ready to play")}
              </span>
              <span className="cst-round-label">
                {target === null ? (
                  t("5-second test")
                ) : (
                  <span data-testid="click-speed-test-target">
                    {t("Clicks to beat")} · {target}
                  </span>
                )}
              </span>
            </div>

            <div className="cst-metrics">
              <div className="cst-time" role="timer" aria-live="off">
                <span className="cst-label">{t("Time remaining")}</span>
                <strong data-testid="click-speed-test-timer">
                  {timeLeft}
                  <span>s</span>
                </strong>
              </div>
              <div className="cst-clicks">
                <span className="cst-label">{t("Clicks")}</span>
                <strong>{clicks}</strong>
              </div>
            </div>
            <div
              className="cst-progress"
              role="progressbar"
              aria-label={t("Time remaining")}
              aria-valuemin={0}
              aria-valuemax={CLICK_SPEED_TEST_DURATION_SECONDS}
              aria-valuenow={Number(timeLeft)}
            >
              <span
                style={{transform: `scaleX(${remainingMs / DURATION_MS})`}}
              />
            </div>

            <div className="cst-stage" ref={stageRef}>
              {showResult ? (
                <div
                  className="cst-result"
                  data-testid="click-speed-test-result"
                  tabIndex={-1}
                  aria-live="polite"
                >
                  <p className="cst-label">{t("Your result")}</p>
                  <div className="cst-result-score">
                    <strong data-testid="click-speed-test-score-cps">
                      {result.clicksPerSecond.toFixed(1)}
                    </strong>
                    <span>CPS</span>
                  </div>
                  <p className="cst-result-summary">
                    <span>
                      {result.clicks === 1
                        ? t("1 click")
                        : t("n clicks", {clicks: result.clicks})}
                    </span>
                    <span aria-hidden="true"> · </span>
                    {comparison()}
                  </p>
                  <div className="cst-actions">
                    {isLocked ? (
                      <Button
                        className="cst-challenge cst-action-disabled"
                        disabled
                      >
                        {t("Play live")}
                      </Button>
                    ) : (
                      <ButtonLink
                        data-testid="click-speed-test-challenge"
                        href="/?entry_point=click_speed_test"
                        className="cst-challenge"
                        onClick={() =>
                          trackEvent("click_speed_test_challenge_click", {
                            clicks: result.clicks,
                            clicks_per_second: result.clicksPerSecond
                          })
                        }
                      >
                        {t("Play live")}
                      </ButtonLink>
                    )}
                    <Button
                      data-testid="click-speed-test-retry"
                      variant="outlined"
                      className="cst-retry"
                      disabled={isLocked}
                      onClick={startTest}
                    >
                      {t("Try again")}
                    </Button>
                  </div>
                  <ShareScore
                    locked={isLocked}
                    clicks={result.clicks}
                    cps={result.clicksPerSecond}
                  />
                </div>
              ) : (
                <Button
                  type="button"
                  data-testid={
                    isCountingDown
                      ? "click-speed-test-countdown"
                      : isRunning
                        ? "click-speed-test-button"
                        : "click-speed-test-start"
                  }
                  className="cst-pad"
                  aria-disabled={isCountingDown || undefined}
                  onKeyDown={(event) => {
                    if (
                      (event.key === "Enter" || event.key === " ") &&
                      (event.repeat || isCountingDown)
                    )
                      event.preventDefault();
                  }}
                  onClick={
                    isCountingDown
                      ? undefined
                      : isRunning
                        ? registerClick
                        : startTest
                  }
                >
                  <svg
                    className="cst-pointer"
                    width="32"
                    height="32"
                    viewBox="0 0 16 16"
                    fill="currentColor"
                    shapeRendering="crispEdges"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M3 1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1H7v2H5v3H3V1Z M7 10h2v2h1v2H8v-2H7Z" />
                  </svg>
                  <strong
                    key={isCountingDown ? countdown : "label"}
                    className={
                      isCountingDown ? "cst-countdown-number" : undefined
                    }
                    aria-live={isCountingDown ? "polite" : "off"}
                    aria-atomic="true"
                  >
                    {isCountingDown
                      ? countdown
                      : isRunning
                        ? t("Click!")
                        : phase === "interrupted"
                          ? t("Try again")
                          : target !== null
                            ? t("Play challenge")
                            : t("Start test")}
                  </strong>
                  <span>
                    {isCountingDown
                      ? t("Get ready")
                      : isRunning
                        ? t("Click or tap anywhere here")
                        : phase === "interrupted"
                          ? t("Stay on this tab until the test ends.")
                          : t("The timer starts after 3–2–1")}
                  </span>
                </Button>
              )}
            </div>
          </section>
          <div className="cst-how">
            <p className="cst-description">
              {t(
                "Click for 5 seconds to measure your clicks per second (CPS)."
              )}
            </p>
            <p className="cst-caption">{t("No account required.")}</p>
            <a className="cst-guide-link" href="#click-speed-test-guide">
              {t("How your CPS is calculated")}{" "}
              <span aria-hidden="true">↓</span>
            </a>
          </div>
        </div>
      </div>
    </main>
  );
};
