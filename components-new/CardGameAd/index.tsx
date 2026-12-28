import {useEffect, useState} from "react";

import {Card} from "components-new/Card";
import {
  AD_LABEL,
  AD_PLACEMENTS,
  adsEnabledForHost,
  AdPlacement,
  ADSENSE_PUBLISHER_ID
} from "lib/ads/placements";
import {waitForAdSlot} from "lib/ads/slot";

import {canDisplayAds} from "./adVisibility";
import GoogleAdUnit from "./GoogleAdUnit";

type AdCardProps = {
  desktop: AdPlacement;
  mobile?: AdPlacement;
  desktopMinWidth?: number;
  className: string;
};

export const AdCard = ({
  desktop,
  mobile,
  desktopMinWidth = 805,
  className
}: AdCardProps) => {
  const [placement, setPlacement] = useState<AdPlacement | null>(null);

  // Select once per mount. Room updates, query strings and resizing should
  // neither refresh a live ad nor change the attributes of a filled slot.
  useEffect(() => {
    if (
      !adsEnabledForHost(window.location.host) ||
      typeof window.matchMedia !== "function" ||
      typeof ResizeObserver !== "function" ||
      typeof MutationObserver !== "function"
    )
      return;
    const wide = window.matchMedia("(min-width: " + desktopMinWidth + "px)");
    const task = waitForAdSlot(() => {
      const selected = wide.matches ? desktop : mobile;
      if (!selected) return false;
      wide.removeEventListener?.("change", task.schedule);
      if (canDisplayAds()) setPlacement(selected);
      return true;
    });
    wide.addEventListener?.("change", task.schedule);
    return () => {
      wide.removeEventListener?.("change", task.schedule);
      task.stop();
    };
  }, [desktop, mobile, desktopMinWidth]);

  if (!placement) return null;

  return (
    <Card className={className}>
      <span className="absolute left-2 top-1 text-[9px] font-bold uppercase leading-none text-primary-600 md:text-[10px]">
        {AD_LABEL}
      </span>
      <GoogleAdUnit placement={placement}>
        {placement.format === "fluid" ? (
          <ins
            className="adsbygoogle"
            style={{display: "block", width: "100%", height: placement.height}}
            data-ad-format="fluid"
            data-ad-layout-key={placement.layoutKey}
            data-ad-client={ADSENSE_PUBLISHER_ID}
            data-ad-slot={placement.slot}
          ></ins>
        ) : (
          <ins
            className="adsbygoogle"
            data-ad-client={ADSENSE_PUBLISHER_ID}
            style={{
              display: "block",
              width: placement.width,
              height: placement.height,
              margin: "0 auto"
            }}
            data-ad-slot={placement.slot}
          ></ins>
        )}
      </GoogleAdUnit>
    </Card>
  );
};

export const CardGameAd = () => (
  <AdCard
    desktop={AD_PLACEMENTS.homeRoomsDesktop}
    mobile={AD_PLACEMENTS.homeRoomsMobile}
    className="relative flex min-h-[96px] w-full items-center justify-center overflow-hidden border-primary-300/70 bg-primary-100 p-0 pt-4 md:min-h-[124px] md:w-64"
  />
);
