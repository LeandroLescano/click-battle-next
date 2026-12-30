import {useEffect, useState} from "react";

import {Card} from "components-new/Card";
import {
  AD_LABEL,
  AD_PLACEMENTS,
  adsEnabledForHost,
  canShowSampleAd,
  AdPlacement,
  ADSENSE_PUBLISHER_ID
} from "lib/ads/placements";
import {waitForAdSlot} from "lib/ads/slot";

import {canDisplayAds} from "./adVisibility";
import GoogleAdUnit from "./GoogleAdUnit";
import {SampleAd} from "./SampleAd";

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
  const [slot, setSlot] = useState<{
    placement: AdPlacement;
    sample: boolean;
  } | null>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const wide = window.matchMedia("(min-width: " + desktopMinWidth + "px)");
    // The sample can resize freely. It never mounts a provider or its tracking.
    if (
      canShowSampleAd(
        window.location.hostname,
        process.env.NEXT_PUBLIC_DEPLOYMENT_ENV
      )
    ) {
      const resize = () => {
        const placement = wide.matches ? desktop : mobile;
        setSlot(placement ? {placement, sample: true} : null);
      };
      resize();
      wide.addEventListener("change", resize);
      return () => wide.removeEventListener("change", resize);
    }

    // A live slot is chosen once. Resizing and room updates must not reload it.
    if (
      !adsEnabledForHost(window.location.host) ||
      typeof ResizeObserver !== "function" ||
      typeof MutationObserver !== "function"
    )
      return;
    const task = waitForAdSlot(() => {
      const selected = wide.matches ? desktop : mobile;
      if (!selected) return false;
      wide.removeEventListener?.("change", task.schedule);
      if (canDisplayAds()) setSlot({placement: selected, sample: false});
      return true;
    });
    wide.addEventListener?.("change", task.schedule);
    return () => {
      wide.removeEventListener?.("change", task.schedule);
      task.stop();
    };
  }, [desktop, mobile, desktopMinWidth]);

  if (!slot) return null;
  const {placement, sample} = slot;
  if (sample)
    return (
      <Card className={className}>
        <SampleAd placement={placement} />
      </Card>
    );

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
    className="relative col-span-full flex min-h-[96px] w-full max-w-[22rem] items-center justify-center justify-self-center overflow-hidden border-primary-300/70 bg-primary-100 p-0 pt-4 md:max-w-none"
  />
);
