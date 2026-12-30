import {useTranslation} from "react-i18next";

import type {AdPlacement} from "lib/ads/placements";

export function SampleAd({placement}: {placement: AdPlacement}) {
  const {t} = useTranslation();
  return (
    <>
      <span className="absolute left-2 top-0.5 text-xs font-bold uppercase leading-none text-primary-600">
        {t("Sample ad")}
      </span>
      <div
        aria-hidden="true"
        data-ad-preview={placement.id}
        className="pointer-events-none grid select-none grid-cols-[57%_43%] items-center overflow-hidden bg-[#ffdb87] text-left text-[#282047] [container-type:inline-size]"
        style={{width: placement.width ?? "100%", height: placement.height}}
      >
        <div className="pl-[5cqw] leading-none">
          <div className="font-tiny5 text-[13cqw]">Wave 08</div>
          <div className="mt-[1cqw] text-[clamp(11px,5cqw,26px)] font-semibold leading-none">
            {t("Wireless headphones")}
          </div>
        </div>
        <svg
          className="h-full w-full"
          viewBox="0 0 112 96"
          fill="currentColor"
          shapeRendering="crispEdges"
        >
          <path fill="#ffb565" d="M35 0h64L75 96H11z" />
          <path d="M34 12h36v4h10v6h6v8h5v13h4v29h-5v7H78V45h5V33h-5v-8h-9v-5H35v5h-9v8h-5v12h5v34H14v-7H9V43h4V30h5v-8h6v-6h10z" />
          <path
            fill="#9784ec"
            d="M34 15h36v3H34zM16 34h3v24h-3zM85 34h3v24h-3z"
          />
          <path d="M22 43h14v4h4v34h-4v4H22v-4h-4V47h4zm46 0h14v4h4v34h-4v4H68v-4h-4V47h4z" />
          <path fill="#a595ff" d="M22 50h5v27h-5zm55 0h5v27h-5z" />
          <path fill="#c4baff" d="M30 47h6v34h-6zm38 0h6v34h-6z" />
          <path
            fill="#fff7da"
            d="M30 48h6v5h-6zm38 0h6v5h-6zM94 9h4v6h6v4h-6v6h-4v-6h-6v-4h6zM5 21h3v4h4v3H8v4H5v-4H1v-3h4z"
          />
          <path d="M46 60h4v9h-4zm7-6h4v21h-4zm7 6h2v9h-2z" />
        </svg>
      </div>
    </>
  );
}
