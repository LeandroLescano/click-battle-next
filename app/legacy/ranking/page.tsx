import Link from "next/link";
import {connection} from "next/server";
import React from "react";

import {RankingList} from "components-new/Ranking/components/RankingList";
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
    <main className="mx-auto flex h-dvh min-h-[32rem] w-full max-w-[58rem] flex-col gap-4 p-4 text-primary-700 dark:text-primary-100 md:p-8">
      <div className="flex items-center gap-4">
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
          <p className="text-lg font-semibold">
            {t("Last update")}: <UpdatedAt date={ranking.lastUpdate} />
          </p>
          <RankingList mode="classic-speed" users={ranking.users} />
        </>
      ) : (
        <RankingPanel />
      )}
    </main>
  );
}
