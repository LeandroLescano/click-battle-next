import {getAuth} from "firebase/auth";
import {Timestamp} from "firebase/firestore";
import {useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {Card} from "components-new/Card";
import {useAuth} from "contexts/AuthContext";
import {trackEvent} from "services/analytics";
import {updateUser} from "services/user";

import "./styles.scss";

export const AllowContactModal = () => {
  const {user, gameUser, isAuthenticated} = useAuth();
  if (
    !isAuthenticated ||
    !user ||
    user.isAnonymous ||
    !gameUser?.key ||
    gameUser.userPreferences
  )
    return null;
  return (
    <ContactQuestion key={user.uid} uid={user.uid} profile={gameUser.key} />
  );
};

function ContactQuestion({uid, profile}: {uid: string; profile: string}) {
  const {t} = useTranslation();
  const {updateGameUser} = useAuth();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const recorded = useRef(false);
  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    trackEvent("show_user_preferences_modal");
  }, []);
  const handlePreference = async (value: boolean) => {
    if (pending || getAuth().currentUser?.uid !== uid) return;
    setPending(true);
    setFailed(false);
    try {
      const changes = {
        userPreferences: {
          allowEmailContact: value,
          lastFeedbackRequest: Timestamp.now()
        }
      };
      await updateUser(profile, changes);
      if (getAuth().currentUser?.uid === uid) updateGameUser(changes);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };
  const label = t("Allow email contact");
  return (
    <aside
      aria-label={label}
      className="contact-question safe-area-bottom fixed inset-x-0 bottom-0 z-10 flex max-h-dvh justify-center overflow-y-auto px-3 py-2"
    >
      <Card className="w-full max-w-sm bg-primary-50 px-4 py-3 text-center text-primary-700 dark:bg-primary-600 dark:text-primary-100">
        <h2 className="text-2xl font-bold leading-tight">{label}</h2>
        <p className="mt-2 text-lg leading-tight">
          {t(
            "I’d like to reach out to you occasionally via email for feedback and updates. You can manage this in your profile settings."
          )}
        </p>
        {failed && (
          <p role="alert">{t("Could not save your changes. Try again.")}</p>
        )}
        <div className="mt-3 flex flex-wrap justify-center gap-3 pb-1">
          <Button
            className="min-h-11 flex-1 rounded-lg px-3 py-1 text-xl font-bold"
            variant="outlined"
            disabled={pending}
            onClick={() => handlePreference(false)}
          >
            {t("Decline")}
          </Button>
          <Button
            className="min-h-11 flex-1 rounded-lg px-3 py-1 text-xl font-bold"
            disabled={pending}
            onClick={() => handlePreference(true)}
          >
            {t("Allow")}
          </Button>
        </div>
      </Card>
    </aside>
  );
}
