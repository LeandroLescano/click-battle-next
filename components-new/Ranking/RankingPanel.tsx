"use client";

import {useRouter} from "next/navigation";
import React, {useTransition} from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {useHydrated} from "hooks/useHydrated";

import type {RankingMode} from "./types";

type Props = {mode?: RankingMode; children?: React.ReactNode};

export function RankingPanel({mode, children}: Props) {
  const {t} = useTranslation();
  const router = useRouter();
  const hydrated = useHydrated();
  const [refreshing, startTransition] = useTransition();

  const results = children ?? (
    <div className="flex max-w-full flex-col items-center gap-4 overflow-y-auto px-2 py-3 text-center text-xl font-semibold text-primary-700 dark:text-primary-100">
      <p role="status">{t("We couldn’t load this ranking.")}</p>
      <Button
        className="px-5 py-3"
        disabled={!hydrated}
        loading={refreshing}
        onClick={() => startTransition(() => router.refresh())}
      >
        {t("Try again")}
      </Button>
    </div>
  );

  if (!mode) {
    return (
      <div className="flex min-h-0 justify-center" aria-busy={refreshing}>
        {results}
      </div>
    );
  }

  return (
    <section
      id="ranking-results"
      role="tabpanel"
      aria-busy={refreshing}
      aria-labelledby={`ranking-tab-${mode}`}
      tabIndex={0}
      className="relative flex min-h-0 flex-1 items-stretch justify-center overflow-hidden"
    >
      {results}
    </section>
  );
}
