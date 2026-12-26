import type {Instrumentation} from "next";

import {privacyFilters, filterSpan} from "./observability/privacy";

const sentryEnabled = process.env.SENTRY_ENABLED === "true";
let sentryImport: Promise<typeof import("@sentry/nextjs")> | null = null;

const loadSentry = () => {
  sentryImport ??= import("@sentry/nextjs");
  return sentryImport;
};

export async function register() {
  if (!sentryEnabled) {
    return;
  }

  const Sentry = await loadSentry();
  if (Sentry.isInitialized()) {
    return;
  }

  Sentry.init({
    ...privacyFilters,
    beforeSendSpan: Sentry.withStaticSpan(filterSpan),
    dsn: process.env.SENTRY_DSN,
    tracesSampleRate: 0.5,
    debug: false,
    enabled: true
  });
}

export const onRequestError: Instrumentation.onRequestError = async (
  ...args
) => {
  if (!sentryEnabled) {
    return;
  }

  const Sentry = await loadSentry();
  Sentry.captureRequestError(...args);
};
