import React, {useState} from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {ProfileModal} from "components-new/ProfileModal";
import {useAuth} from "contexts/AuthContext";

import {BrandTitle} from "./BrandTitle";

export const Header = () => {
  const [showProfileModal, setShowProfileModal] = useState(false);

  const {signOut} = useAuth();
  const {t} = useTranslation();

  return (
    <header className="flex flex-wrap justify-between items-center gap-2">
      <BrandTitle compact />
      <div className="ml-auto flex items-center gap-1.5 md:gap-9">
        <Button
          onClick={signOut}
          variant="outlined"
          className="min-h-11 px-1.5 md:px-4 py-0.5 uppercase text-base md:text-2xl md:min-w-36"
        >
          {t("Log out")}
        </Button>
        <Button
          variant="outlined"
          className="min-h-11 px-1.5 md:px-4 py-0.5 uppercase text-base md:text-2xl md:min-w-36 bg-primary-500 !text-white"
          onClick={() => setShowProfileModal(true)}
        >
          {t("Profile")}
        </Button>
        <ProfileModal
          show={showProfileModal}
          onClose={() => setShowProfileModal(false)}
        />
      </div>
    </header>
  );
};
