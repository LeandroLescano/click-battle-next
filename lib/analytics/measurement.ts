import {SITE_ORIGIN} from "../seo/config.ts";
import {SEO_ROUTES} from "../seo/routes.ts";

const publicRoutes = new Set([
  ...Object.values(SEO_ROUTES).map((r) => r.path),
  "/legacy",
  "/legacy/ranking"
]);
const marketingParams = [
  "utm_id",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content"
];

export function isProductionSite(
  deployment: string | undefined,
  host: string | null
) {
  return deployment === "production" && host === new URL(SITE_ORIGIN).host;
}

export function measurementUrl(raw: string) {
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    if (url.origin !== SITE_ORIGIN) return url.origin;
    const room = url.pathname.match(/^\/(legacy\/)?game(?:\/|$)/);
    if (room) return url.origin + (room[1] ? "/legacy/game" : "/game");
    const clean = new URL(
      publicRoutes.has(url.pathname) ? url.pathname : "/404",
      SITE_ORIGIN
    );
    if (url.searchParams.get("entry_point") === "click_speed_test")
      clean.searchParams.set("entry_point", "click_speed_test");
    for (const key of marketingParams) {
      const value = url.searchParams.get(key);
      if (value && /^[a-z0-9 ._~-]{1,80}$/i.test(value))
        clean.searchParams.set(key, value);
    }
    return clean.href;
  } catch {
    return "";
  }
}

// Keep application-specific event data small and free of identity fields.
const allowed = new Set([
  "action",
  "adPlacement",
  "adFormat",
  "adEvent",
  "availableWidth",
  "clickInterval",
  "clicks",
  "clicksPerSecond",
  "clicks_per_second",
  "durationSeconds",
  "duration_seconds",
  "entry_point",
  "falseStarts",
  "fastestReactionMs",
  "gameMode",
  "inputType",
  "isAnonymously",
  "isRegistered",
  "isRematch",
  "maxClicks",
  "maxUsers",
  "method",
  "outcome",
  "playedAsAnonymous",
  "possiblePos",
  "reactionMs",
  "reactionWindowMs",
  "resultStatus",
  "route",
  "suspicionCounter",
  "users",
  "validReactions",
  "viaInvite",
  "wait_seconds",
  "within_two_minutes",
  "withCustomName",
  "withPassword"
]);

export function measurementParams(
  params: object
): Record<string, string | number> {
  const clean: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (!allowed.has(key)) continue;
    if (typeof value === "boolean") clean[key] = Number(value);
    if (typeof value === "number" && Number.isFinite(value)) clean[key] = value;
    if (
      typeof value === "string" &&
      !["users", "wait_seconds", "within_two_minutes"].includes(key)
    )
      clean[key] = value;
  }
  return clean;
}
