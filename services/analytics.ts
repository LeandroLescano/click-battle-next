import {
  initializeAnalytics,
  logEvent,
  type Analytics
} from "firebase/analytics";
import {getApp, getApps, initializeApp} from "firebase/app";

import {
  isProductionSite,
  measurementParams,
  measurementUrl
} from "lib/analytics/measurement";
import {firebaseConfig} from "resources/config";

let analytics: Analytics | undefined;

const canMeasure = () =>
  typeof window !== "undefined" &&
  process.env.NODE_ENV === "production" &&
  isProductionSite(
    process.env.NEXT_PUBLIC_DEPLOYMENT_ENV,
    window.location.host
  );

const pageDetails = () => ({
  page_location: measurementUrl(window.location.href),
  page_referrer: measurementUrl(document.referrer)
});

// Let the Firebase config send the first page view once, including on pages
// without button or ad events. Never initialize analytics just for a preview.
export function initializeSiteMeasurement() {
  if (!analytics && canMeasure()) {
    try {
      const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
      analytics = initializeAnalytics(app, {config: pageDetails()});
    } catch {
      /* The SDK may be unavailable. */
    }
  }
  return analytics;
}

// A blocked or unavailable analytics SDK must not interrupt authentication,
// navigation, multiplayer writes or error recovery.
export function trackEvent(name: string, params: object = {}) {
  if (typeof window === "undefined") return;
  try {
    const payload = {...measurementParams(params), ...pageDetails()};
    if (!canMeasure()) {
      window.dispatchEvent(
        new CustomEvent("clickbattle:analytics", {
          detail: {name, params: payload}
        })
      );
      return;
    }
    const instance = initializeSiteMeasurement();
    if (instance) logEvent(instance, name, payload);
  } catch {
    // Analytics is optional.
  }
}
