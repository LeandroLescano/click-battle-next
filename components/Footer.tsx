import Image from "next/image";
import Link from "next/link";
import {useRouter} from "next/navigation";
import React, {useState} from "react";
import {
  Dropdown,
  DropdownButton,
  OverlayTrigger,
  Tooltip
} from "react-bootstrap";
import {useTranslation} from "react-i18next";

import {CoffeeLink} from "components-new/CoffeeLink";
import {FeedbackActions} from "components-new/FeedbackActions";
import {useAuth} from "contexts/AuthContext";
import {languages} from "i18n/settings";
import {trackEvent} from "services/analytics";

import {ModalLogin} from "./ModalLogin";

export const Footer = () => {
  const [showModal, setShowModal] = useState(false);
  const {user, gameUser, signOut} = useAuth();
  const {t, i18n} = useTranslation();
  const router = useRouter();

  const toggleModal = () => setShowModal((prev) => !prev);

  const handleSwitchNewStyle = () => {
    trackEvent("switch_to_new_style");
    router.replace("/");
  };

  return (
    <>
      <footer className="mt-auto d-flex flex-column-reverse flex-md-row justify-content-centers justify-content-md-between w-100 align-items-baseline pb-2">
        <div className="footer mx-auto mx-md-0">
          <CoffeeLink />
        </div>
        {user && !user.isAnonymous ? (
          <div className="d-flex gap-2 mx-auto mx-md-0 my-2">
            <FeedbackActions />
            <span aria-hidden="true"> | </span>
            <Link href="/ranking">{t("Ranking")}</Link>
            <span>|</span>
            <button type="button" onClick={handleSwitchNewStyle}>
              {t("Try new style")}
            </button>
          </div>
        ) : (
          <div className="d-flex gap-2 justify-content-center w-sm-100 flex-fill align-self-center pb-sm-2 pb-0">
            <Link href="/ranking">{t("Ranking")}</Link>
            <span>|</span>
            <button type="button" onClick={toggleModal}>
              {t("Save my data")}
            </button>
            <span>|</span>
            <button type="button" onClick={handleSwitchNewStyle}>
              {t("Try new style")}
            </button>
          </div>
        )}
        {gameUser?.username && (
          <div className="txt-user text-center mx-auto mx-md-0 mt-1 d-flex align-items-center gap-2">
            <DropdownButton
              title={
                <Image
                  src={`/flags/${i18n.language}.svg`}
                  width={34}
                  height={25}
                  alt={i18n.language}
                />
              }
              variant="secondary"
              size="sm"
              drop="up"
            >
              {languages.map((lang) => (
                <Dropdown.Item
                  as="button"
                  key={lang}
                  active={i18n.language === lang}
                  onClick={() => void i18n.changeLanguage(lang)}
                >
                  <Image
                    src={`/flags/${lang}.svg`}
                    alt={lang}
                    width={34}
                    height={25}
                  />
                </Dropdown.Item>
              ))}
            </DropdownButton>
            <OverlayTrigger
              overlay={
                <Tooltip>{t("Logged as", {name: gameUser.username})}</Tooltip>
              }
            >
              <Image
                src="/icons/clicky-right.svg"
                alt=""
                height={35}
                width={35}
              />
            </OverlayTrigger>
            <button className="btn-logout btn-click" onClick={signOut}>
              {t("Log out")}
            </button>
          </div>
        )}
      </footer>

      <ModalLogin
        allowAnonymous={false}
        show={showModal}
        onClose={toggleModal}
      />
    </>
  );
};
