import Link from "next/link";
import React, {memo, useCallback, useState} from "react";
import {useTranslation} from "react-i18next";

import {AllowContactModal} from "components-new/AllowContactModal";
import {ContactModal} from "components-new/ContactModal";
import {FeedbackModal} from "components-new/FeedbackModal";
import {LoginModal} from "components-new/LoginModal";
import {useAuth} from "contexts/AuthContext";
import {useTheme} from "contexts/ThemeContext";

export const Footer = memo(() => {
  const [showModal, setShowModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactTitle, setContactTitle] = useState<string>();
  const [contactPlaceholder, setContactPlaceholder] = useState<string>();

  const {user} = useAuth();
  const {t} = useTranslation();
  const {cafecitoVariant} = useTheme();

  const handleFeedback = () => {
    setShowFeedbackModal(true);
  };

  const handleOnCloseContactModal = () => {
    setShowContactModal(false);
    setContactTitle(undefined);
    setContactPlaceholder(undefined);
  };

  const toggleModal = useCallback(() => setShowModal((prev) => !prev), []);

  return (
    <>
      <footer className="safe-area-bottom mt-auto flex flex-col sm:flex-row flex-wrap gap-2 text-sm md:text-2xl font-semibold text-primary-700 dark:text-primary-100 justify-center md:justify-between w-full items-center md:pb-2">
        <div className="mx-auto md:mx-0 md:pt-2 w-32 md:w-auto">
          <a
            href="https://cafecito.app/leanlescano"
            rel="noreferrer"
            target="_blank"
          >
            <img
              srcSet={`https://cdn.cafecito.app/imgs/buttons/button_${cafecitoVariant}.png 1x, https://cdn.cafecito.app/imgs/buttons/button_${cafecitoVariant}_2x.png 2x, https://cdn.cafecito.app/imgs/buttons/button_${cafecitoVariant}_3.75x.png 3.75x`}
              src={`https://cdn.cafecito.app/imgs/buttons/button_${cafecitoVariant}.png`}
              alt="Invitame un café en cafecito.app"
            />
          </a>
        </div>
        {user && !user.isAnonymous ? (
          <div className="flex flex-wrap justify-center gap-2 mx-auto md:mx-0 my-2 uppercase">
            <button
              type="button"
              className="uppercase"
              onClick={handleFeedback}
            >
              Feedback
            </button>
            <span aria-hidden="true"> | </span>
            <button
              type="button"
              className="uppercase"
              onClick={() => setShowContactModal(true)}
            >
              {t("Contact")}
            </button>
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
      <FeedbackModal
        show={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
        onRequestContact={({title, text}) => {
          setContactTitle(title);
          setContactPlaceholder(text);
          setShowContactModal(true);
        }}
      />
      <ContactModal
        show={showContactModal}
        onClose={handleOnCloseContactModal}
        title={contactTitle}
        text={contactPlaceholder}
      />
      <AllowContactModal />
    </>
  );
});

Footer.displayName = "Footer";
