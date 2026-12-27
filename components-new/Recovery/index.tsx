"use client";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {ButtonLink} from "components-new/Button/ButtonLink";
import {useHydrated} from "hooks/useHydrated";

export function Recovery({
  message,
  retry,
  home = "/",
  homeLabel
}: {
  message: string;
  retry?: VoidFunction;
  home?: string;
  homeLabel?: string;
}) {
  const {t} = useTranslation();
  const hydrated = useHydrated();
  return (
    <main className="grid min-h-dvh place-items-center px-4 text-center text-primary-600 dark:text-primary-100">
      <div className="flex flex-col gap-6">
        <div role="alert">
          <h1 className="text-balance text-3xl font-bold sm:text-5xl">
            {message}
          </h1>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4 text-xl">
          <Button
            className="px-5 py-3"
            disabled={!hydrated}
            onClick={retry ?? (() => window.location.reload())}
          >
            {t("Try again")}
          </Button>
          <ButtonLink
            href={home}
            prefetch={false}
            variant="outlined"
            className="px-5 py-3"
          >
            {homeLabel ?? t("Back to home")}
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
