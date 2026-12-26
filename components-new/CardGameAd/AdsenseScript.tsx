import {headers} from "next/headers";

import {adsEnabledForHost, ADSENSE_PUBLISHER_ID} from "lib/ads/placements";

// Only the lobby and ranking render this server component. A direct room
// visit must not load the ad network, even on the production host.
export async function AdsenseScript() {
  const host = (await headers()).get("host");
  if (!adsEnabledForHost(host)) return null;

  return (
    <script
      async
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_PUBLISHER_ID}`}
      crossOrigin="anonymous"
    />
  );
}
