"use client";

import Image from "next/image";
import {useTranslation} from "react-i18next";

export function Loading() {
  const {t} = useTranslation();
  return (
    <div role="status" className="grid h-dvh w-full place-items-center">
      <Image
        alt=""
        src="/logo/logo.svg"
        width={144}
        height={146}
        unoptimized
        className="h-auto w-[min(35vw,30dvh,144px)] motion-safe:animate-pulse"
      />
      <span className="sr-only">{t("Loading...")}</span>
    </div>
  );
}
