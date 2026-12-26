import {useState} from "react";
import {useTranslation} from "react-i18next";

import {ContactModal} from "components-new/ContactModal";
import {FeedbackModal} from "components-new/FeedbackModal";

export const FeedbackActions = () => {
  const {t} = useTranslation();
  const [ratingOpen, setRatingOpen] = useState(false);
  const [contact, setContact] = useState<{
    title?: string;
    text?: string;
  } | null>(null);

  return (
    <>
      <button type="button" onClick={() => setRatingOpen(true)}>
        {t("Feedback")}
      </button>
      <span aria-hidden="true"> | </span>
      <button type="button" onClick={() => setContact({})}>
        {t("Contact")}
      </button>
      <FeedbackModal
        show={ratingOpen}
        onClose={() => setRatingOpen(false)}
        onRequestContact={setContact}
      />
      <ContactModal
        show={!!contact}
        onClose={() => setContact(null)}
        title={contact?.title}
        text={contact?.text}
      />
    </>
  );
};
