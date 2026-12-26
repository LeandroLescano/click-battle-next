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
    <header className="flex justify-between items-center">
      <BrandTitle />
      <div className="flex items-center gap-1 md:gap-9 flex-col-reverse md:flex-row">
        <Button
          onClick={signOut}
          variant="outlined"
          className="min-h-8 px-4 py-0.5 uppercase text-sm md:text-2xl md:min-w-36 w-full md:w-fit"
        >
          {t("Log out")}
        </Button>
        <Button
          variant="outlined"
          className="min-h-8 px-4 py-0.5 uppercase text-sm md:text-2xl md:min-w-36 w-full md:w-fit bg-primary-300 !text-white"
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
