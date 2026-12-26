"use client";

import {useEffect} from "react";
import {useTranslation} from "react-i18next";

import {Recovery} from "components-new/Recovery";

export default function LegacyError({
  error,
  reset
}: {
  error: Error & {digest?: string};
  reset: VoidFunction;
}) {
  const {t} = useTranslation();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Recovery
      message={t("We couldn’t load this page.")}
      retry={reset}
      home="/legacy"
    />
  );
}
