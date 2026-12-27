import Link from "next/link";
import React from "react";

import {RankingList} from "components-new/Ranking/components/RankingList";
import {UpdatedAt} from "components-new/Ranking/UpdatedAt";
import {getServerTranslations} from "i18n/server";
import {LeftArrow} from "icons/LeftArrow";
import {customInitApp} from "lib/firebase-admin-config";
import {loadClassicRanking} from "lib/ranking/loadClassic";

customInitApp();

export default async function Ranking() {
  const {t} = await getServerTranslations("translation");
  const {users, lastUpdate} = await loadClassicRanking();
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
      <p className="text-lg font-semibold">
        {t("Last update")}: <UpdatedAt date={lastUpdate} />
      </p>
      <RankingList mode="classic-speed" users={users} />
    </main>
  );
}
