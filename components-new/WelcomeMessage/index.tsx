import {Transition} from "@headlessui/react";
import React from "react";
import {useTranslation} from "react-i18next";

export const WelcomeMessage = () => {
  const {t} = useTranslation();

  return (
    <Transition show appear>
      <section className="space-y-3">
        <div className="flex items-start gap-2">
          <h1 className="text-2xl leading-tight md:text-4xl lg:text-5xl font-bold text-primary-600 dark:text-primary-100">
            {t("Start a room in seconds")}
          </h1>
        </div>
        <p className="hidden lg:block mt-2 max-w-[34rem] text-primary-500 dark:text-primary-200 text-sm md:text-3xl">
          {t("Create a room, invite friends, and start a match in seconds.")}
        </p>
      </section>
    </Transition>
  );
};
