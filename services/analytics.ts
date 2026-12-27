import {
  initializeAnalytics,
  logEvent,
  type Analytics
} from "firebase/analytics";
import {getApp, getApps, initializeApp} from "firebase/app";

import {
  createPageObserver,
  isProductionSite,
  measurementParams,
  type PageDetails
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

const observe = createPageObserver();

function send(name: string, details: PageDetails, params: object = {}) {
  const payload = {...measurementParams(params), ...details};
  if (!canMeasure()) {
    window.dispatchEvent(
      new CustomEvent("clickbattle:analytics", {
        detail: {name, params: payload}
      })
    );
    return;
  }
  if (!analytics) {
    const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    // This adapter owns the first and subsequent views. Keep GA4 history
    // measurement disabled to avoid a second view with the unsanitized URL.
    analytics = initializeAnalytics(app, {
      config: {...details, send_page_view: false}
    });
  }
  logEvent(analytics, name, payload);
}

// A child can log its first interaction before the root effect runs. In
// either order, put the page view first and use the last screen as referrer.
function currentPage() {
  const {changed, details} = observe(
    window.location.href,
    document.referrer,
    window.location.origin
  );
  if (changed) send("page_view", details);
  return details;
}

export function trackPageView() {
  if (typeof window === "undefined") return;
  try {
    currentPage();
  } catch {
    // A blocked tag must not interrupt navigation.
  }
}

export function trackEvent(name: string, params: object = {}) {
  if (typeof window === "undefined") return;
  try {
    send(name, currentPage(), params);
  } catch {
    // Analytics is optional.
  }
}
