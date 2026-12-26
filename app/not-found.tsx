"use client";

import dynamic from "next/dynamic";
import React from "react";
import {useTranslation} from "react-i18next";

import {ButtonLink} from "components-new/Button/ButtonLink";

const PointerAnimation = dynamic(
  () => import("../components-new/PointerAnimation")
);

const NotFound = () => {
  const {t} = useTranslation();
  return (
    <>
      <main className="text-center text-3xl md:text-4xl text-balance">
        <div className="min-h-dvh flex flex-col items-center justify-center gap-4">
          <h1 className="text-9xl font-bold text-primary-400 dark:text-primary-200">
            404
          </h1>
          <p className="text-primary-600 dark:text-primary-100">
            {t("We couldn't find this page.")}
          </p>
          <ButtonLink href="/" className="p-2 mt-4 text-xl">
            {t("Back to home")}
          </ButtonLink>
        </div>
      </main>
      <PointerAnimation />
    </>
  );
};

export default NotFound;
