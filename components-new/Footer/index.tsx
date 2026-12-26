import Link from "next/link";
import React, {memo, useCallback, useState} from "react";
import {useTranslation} from "react-i18next";

import {AllowContactModal} from "components-new/AllowContactModal";
import {CoffeeLink} from "components-new/CoffeeLink";
import {FeedbackActions} from "components-new/FeedbackActions";
import {LoginModal} from "components-new/LoginModal";
import {useAuth} from "contexts/AuthContext";

export const Footer = memo(() => {
  const [showModal, setShowModal] = useState(false);
  const {user} = useAuth();
  const {t} = useTranslation();

  const toggleModal = useCallback(() => setShowModal((prev) => !prev), []);

  return (
    <>
      <footer className="safe-area-bottom mt-auto flex flex-col sm:flex-row flex-wrap gap-2 text-sm md:text-2xl font-semibold text-primary-700 dark:text-primary-100 justify-center md:justify-between w-full items-center md:pb-2">
        <div className="mx-auto md:mx-0 md:pt-2">
          <CoffeeLink />
        </div>
        {user && !user.isAnonymous ? (
          <div className="flex flex-wrap justify-center gap-2 mx-auto md:mx-0 my-2 uppercase">
            <FeedbackActions />
            <span aria-hidden="true"> | </span>
            <Link href="/how-to-play">{t("How to play")}</Link>
            <span aria-hidden="true"> | </span>
            <Link href="/ranking">{t("Ranking")}</Link>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center md:justify-end self-center gap-2 uppercase">
            <Link href="/how-to-play">{t("How to play")}</Link>
            <span aria-hidden="true"> | </span>
            <Link href="/ranking">{t("Ranking")}</Link>
            <span aria-hidden="true"> | </span>
            <button type="button" className="uppercase" onClick={toggleModal}>
              {t("Save my data")}
            </button>
          </div>
        )}
      </footer>
      <LoginModal
        allowAnonymous={false}
        show={showModal}
        onClose={toggleModal}
      />
      <AllowContactModal />
    </>
  );
});

Footer.displayName = "Footer";
