import * as Sentry from "@sentry/nextjs";

import {privacyFilters, filterSpan} from "./observability/privacy";

const sentryEnabled = process.env.SENTRY_ENABLED === "true";

if (sentryEnabled && !Sentry.isInitialized()) {
  Sentry.init({
    ...privacyFilters,
    beforeSendSpan: Sentry.withStaticSpan(filterSpan),
    dsn: process.env.SENTRY_DSN,
    tracesSampleRate: 0.5,
    debug: false,
    enabled: true
  });
}

export const onRouterTransitionStart = sentryEnabled
  ? Sentry.captureRouterTransitionStart
  : () => {};
