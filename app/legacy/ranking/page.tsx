import Link from "next/link";
import {connection} from "next/server";
import React from "react";

import {RankingList} from "components-new/Ranking/components/RankingList";
import {RankingFrame} from "components-new/Ranking/RankingFrame";
import {RankingPanel} from "components-new/Ranking/RankingPanel";
import {UpdatedAt} from "components-new/Ranking/UpdatedAt";
import {getServerTranslations} from "i18n/server";
import {LeftArrow} from "icons/LeftArrow";
import {loadClassicRanking} from "lib/ranking/loadClassic";

export default async function Ranking() {
  await connection();
  const {t} = await getServerTranslations("translation");
  const ranking = await loadClassicRanking().catch(() => {
    console.warn("Classic ranking temporarily unavailable");
    return null;
  });
  return (
    <RankingFrame>
      <div className="mx-auto flex w-full max-w-[58rem] flex-wrap items-center gap-4 text-primary-700 dark:text-primary-100">
        <Link
          href="/legacy"
          aria-label={t("Go Back!")}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-current"
        >
          <LeftArrow />
        </Link>
        <h1 className="text-3xl font-bold md:text-5xl">{t("Click masters")}</h1>
      </div>
      {ranking ? (
        <>
          <p className="mx-auto w-full max-w-[58rem] text-lg font-semibold text-primary-700 dark:text-primary-100">
            {t("Last update")}: <UpdatedAt date={ranking.lastUpdate} />
          </p>
          <RankingList mode="classic-speed" users={ranking.users} />
        </>
      ) : (
        <RankingPanel />
      )}
    </RankingFrame>
  );
}
