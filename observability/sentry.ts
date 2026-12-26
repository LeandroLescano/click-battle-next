// observability/sentry.ts
import {
  addBreadcrumb,
  metrics,
  startInactiveSpan,
  startSpan
} from "@sentry/nextjs";

export const diagnosticsEnabled = process.env.SENTRY_ENABLED === "true";

const detectPlatformWeb = () => {
  if (typeof window === "undefined") return "server";

  const isMobile = window.matchMedia("(max-width: 767px)").matches;
  return isMobile ? "web_mobile" : "web_desktop";
};

const DEFAULT_ATTRIBUTES = {
  platform: detectPlatformWeb(),
  env: process.env.NODE_ENV ?? "unknown",
  version: process.env.NEXT_PUBLIC_APP_VERSION ?? "unknown"
};

export function withSpan<T>(name: string, fn: () => T) {
  if (!diagnosticsEnabled) return fn();
  const span = startInactiveSpan({name});

  try {
    return fn();
  } finally {
    span?.end();
  }
}

export function withSpanMin<T>(
  name: string,
  minDurationMs: number,
  callback: () => T
) {
  if (!diagnosticsEnabled) return callback();
  const start = performance.now();

  return startSpan({name}, (span) => {
    const result = callback();
    const duration = performance.now() - start;

    if (span) {
      if (duration < minDurationMs) {
        span.updateName(`discarded:${name}`);
        span.end();
      } else {
        span.setAttribute("duration_ms", duration);
        span.end();
      }
    }

    return result;
  });
}

export function breadcrumb(
  category: string,
  message: string,
  data: {[key: string]: unknown} | undefined = {}
) {
  if (!diagnosticsEnabled) return;
  addBreadcrumb({
    category,
    message,
    data,
    level: "info"
  });
}

const breadcrumbCache = new Map<string, number>();

export function breadcrumbOnce(
  category: string,
  message: string,
  data?: Record<string, unknown>,
  minIntervalMs = 500
) {
  if (!diagnosticsEnabled) return;
  const key = `${category}:${message}`;
  const now = performance.now();
  const last = breadcrumbCache.get(key) ?? 0;

  if (now - last < minIntervalMs) {
    return;
  }

  breadcrumbCache.set(key, now);

  addBreadcrumb({
    category,
    message,
    data
  });
}

export function metricCounter(
  name: string,
  value: number = 1,
  tags?: Record<string, string | number | boolean>,
  sampleRate: number = 1.0
) {
  if (!diagnosticsEnabled || (sampleRate < 1 && Math.random() >= sampleRate))
    return;

  metrics.count(name, value, {
    attributes: {...DEFAULT_ATTRIBUTES, ...tags}
  });
}

export function metricGauge(
  name: string,
  value: number,
  tags?: Record<string, string | number | boolean>,
  sampleRate: number = 1.0
) {
  if (!diagnosticsEnabled || (sampleRate < 1 && Math.random() >= sampleRate))
    return;

  metrics.gauge(name, value, {
    attributes: {...DEFAULT_ATTRIBUTES, ...tags}
  });
}

export function metricTiming(
  name: string,
  value: number,
  attributes?: Record<string, string | number | boolean>,
  sampleRate: number = 1.0
) {
  if (!diagnosticsEnabled || (sampleRate < 1 && Math.random() >= sampleRate))
    return;

  metrics.distribution(name, value, {
    attributes: {...DEFAULT_ATTRIBUTES, ...attributes},
    unit: "millisecond"
  });
}

const lastMetricValues = new Map<string, unknown>();

export function metricGaugeOnce(
  name: string,
  value: number,
  tags?: Record<string, string | number | boolean>,
  sampleRate?: number
) {
  if (!diagnosticsEnabled) return;
  const last = lastMetricValues.get(name);
  if (last === value) return; // no cambió → no mandar
  lastMetricValues.set(name, value);
  metricGauge(name, value, tags, sampleRate);
}
