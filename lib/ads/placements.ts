import {isProductionSite} from "../analytics/measurement.ts";

export type AdPlacement = {
  format: "fixed" | "fluid";
  height: number;
  id: "home_rooms_desktop" | "home_rooms_mobile" | "ranking_bottom_desktop";
  layoutKey?: string;
  minWidth: number;
  slot: string;
  width?: number;
};

export const AD_LABEL = "Advertisements";

export const ADSENSE_PUBLISHER_ID =
  process.env.NEXT_PUBLIC_ADSENSE_PUBLISHER_ID ?? "";

type AdPolicy = {
  host: string | null;
  deployment: string | undefined;
  enabled: string | undefined;
  publisher: string;
};

export const canServeAds = ({host, deployment, publisher, enabled}: AdPolicy) =>
  isProductionSite(deployment, host) &&
  enabled !== "false" &&
  /^ca-pub-\d{16}$/.test(publisher);

export const canShowSampleAd = (
  hostname: string,
  deployment: string | undefined
) =>
  deployment === "preview" &&
  (hostname.endsWith(".vercel.app") ||
    hostname === "localhost" ||
    hostname === "127.0.0.1");

export const adsEnabledForHost = (host: string | null) =>
  process.env.NODE_ENV === "production" &&
  canServeAds({
    host,
    deployment: process.env.NEXT_PUBLIC_DEPLOYMENT_ENV,
    enabled: process.env.NEXT_PUBLIC_ADS_ENABLED,
    publisher: ADSENSE_PUBLISHER_ID
  });

export const getAvailableAdWidth = (
  containerWidth: number,
  slotWidth: number
) => Math.min(containerWidth, slotWidth);

export const AD_PLACEMENTS = {
  homeRoomsDesktop: {
    id: "home_rooms_desktop",
    format: "fluid",
    slot: "9606023479",
    layoutKey: "-gv-9+1i-2s+2u",
    minWidth: 250,
    height: 180
  },
  homeRoomsMobile: {
    id: "home_rooms_mobile",
    format: "fixed",
    slot: "4369393021",
    minWidth: 149,
    width: 149,
    height: 63
  },
  rankingBottomDesktop: {
    id: "ranking_bottom_desktop",
    format: "fluid",
    slot: "9606023479",
    layoutKey: "-gv-9+1i-2s+2u",
    minWidth: 250,
    height: 120
  }
} satisfies Record<string, AdPlacement>;
