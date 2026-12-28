"use client";

import {useTranslation} from "react-i18next";

import {ButtonLink} from "components-new/Button/ButtonLink";
import {LanguageDropdown} from "components-new/LanguageDropdown";
import {LeftArrow} from "icons/LeftArrow";

const GUIDE_SECTIONS = [
  {
    number: "01",
    title: "Create a room or join one",
    body: "Use the lobby to open your own match or jump into an available room with a shared link."
  },
  {
    number: "02",
    title: "Invite your players",
    body: "Share the room link, wait for everyone to appear, and use a password only when you want a private match."
  },
  {
    number: "03",
    title: "Start fast, play fast",
    body: "Click Battle is built for quick rounds, instant rematches, and simple controls on desktop or phone."
  },
  {
    number: "04",
    title: "Come back for rematches",
    body: "Replay with the same group, switch rooms, or check the ranking when someone wants proof."
  }
] as const;

export const PlayOnlineGuide = () => {
  const {t} = useTranslation();

  return (
    <main className="min-h-dvh px-[min(1.25rem,6.25vw)] py-6 text-primary-700 md:px-8 md:py-8">
      <div className="relative mx-auto flex w-full max-w-[96rem] flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-[min(1rem,4vw)] [&>:last-child]:ms-auto">
          <ButtonLink
            href="/"
            variant="outlined"
            className="inline-flex min-h-11 items-center gap-1 px-2.5 py-0.5 text-lg md:gap-2 md:px-5 md:py-1 md:text-2xl"
          >
            <LeftArrow />
            {t("Go Back!")}
          </ButtonLink>
          <LanguageDropdown />
        </div>

        <section className="flex w-full max-w-[72rem] flex-col gap-8">
          <div className="flex flex-col gap-4 border-b border-primary-300/80 pb-6 md:pb-8">
            <p className="text-base font-bold uppercase tracking-[0.18em] text-primary-500 dark:text-primary-200 md:text-lg">
              {t("How to play")}
            </p>
            <h1 className="max-w-[56rem] text-4xl font-bold leading-[0.95] text-primary-600 dark:text-primary-100 md:text-6xl">
              {t("How to start a Click Battle")}
            </h1>
            <p className="max-w-[52rem] text-xl font-semibold text-primary-600 dark:text-primary-100 md:text-2xl">
              {t(
                "Open the lobby, create a room or join one, invite your players, and start as soon as everyone is ready."
              )}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <ButtonLink
                href="/"
                className="min-h-11 px-3 py-2 text-lg uppercase md:px-6 md:text-xl"
              >
                {t("Open lobby")}
              </ButtonLink>
              <ButtonLink
                href="/ranking"
                variant="outlined"
                className="min-h-11 px-3 py-2 text-lg uppercase md:px-6 md:text-xl"
              >
                {t("View ranking")}
              </ButtonLink>
              <ButtonLink
                href="/click-speed-test"
                variant="outlined"
                className="min-h-11 px-3 py-2 text-lg uppercase md:px-6 md:text-xl"
              >
                {t("Try the Click Speed Test")}
              </ButtonLink>
            </div>
          </div>

          <div className="grid gap-4 pb-2 md:gap-6">
            {GUIDE_SECTIONS.map((section) => (
              <article
                key={section.number}
                className="grid gap-2 border-b border-primary-300/80 pb-4 md:grid-cols-[5.5rem_minmax(0,1fr)] md:gap-8 md:pb-6"
              >
                <p className="text-lg font-bold text-primary-400 md:pt-1 md:text-3xl">
                  {section.number}
                </p>
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold text-primary-600 dark:text-primary-100 md:text-4xl">
                    {t(section.title)}
                  </h2>
                  <p className="max-w-[50rem] text-xl font-medium text-primary-600 dark:text-primary-100 md:text-2xl">
                    {t(section.body)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
};
