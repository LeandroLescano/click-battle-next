"use client";
import React, {ReactNode, useEffect, useRef} from "react";

import {AdPlacement, getAvailableAdWidth} from "lib/ads/placements";
import {waitForAdSlot} from "lib/ads/slot";
import {trackAdLifecycle} from "lib/ads/tracking";

type Props = {
  children: ReactNode;
  placement: AdPlacement;
};

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

const GoogleAdUnit = ({children, placement}: Props) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pushedRef = useRef(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const trackedEvents = new Set<string>();

    const trackOnce = (
      event: Parameters<typeof trackAdLifecycle>[1],
      data?: Parameters<typeof trackAdLifecycle>[2]
    ) => {
      if (trackedEvents.has(event)) return;
      trackedEvents.add(event);
      trackAdLifecycle(placement, event, data);
    };

    const pushAd = () => {
      if (!container.isConnected || pushedRef.current) return true;

      const slot = container.querySelector<HTMLElement>("ins.adsbygoogle");
      if (!slot) return false;
      if (slot.dataset.adStatus || slot.dataset.adsbygoogleStatus) return true;

      const containerWidth = container.getBoundingClientRect().width;
      const slotWidth = slot.getBoundingClientRect().width;
      const availableWidth = getAvailableAdWidth(containerWidth, slotWidth);

      if (availableWidth < placement.minWidth) {
        trackOnce("hidden_by_size", {availableWidth});
        return false;
      }

      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
        trackOnce("push", {availableWidth});
      } catch (err) {
        trackOnce("push_error", {availableWidth});
        console.error(err);
      }

      pushedRef.current = true;
      return true;
    };

    trackOnce("rendered");

    const slot = container.querySelector<HTMLElement>("ins.adsbygoogle");
    const observer = new ResizeObserver(() => task.schedule());
    const task = waitForAdSlot(() => {
      if (!pushAd()) return false;
      observer.disconnect();
      return true;
    });
    observer.observe(container);
    if (slot) observer.observe(slot);

    const mutationObserver = new MutationObserver(() => {
      if (slot?.dataset.adStatus === "filled") {
        trackOnce("filled");
      }

      if (slot?.dataset.adStatus === "unfilled") {
        trackOnce("unfilled");
      }
    });

    if (slot) {
      mutationObserver.observe(slot, {
        attributeFilter: ["data-ad-status"],
        attributes: true
      });
    }

    return () => {
      task.stop();
      observer.disconnect();
      mutationObserver.disconnect();
    };
  }, [placement]);

  return (
    <div
      ref={containerRef}
      className="google-ad-unit w-full"
      data-ad-placement={placement.id}
    >
      {children}
    </div>
  );
};

export default GoogleAdUnit;
