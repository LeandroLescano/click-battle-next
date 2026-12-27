import {useTranslation} from "react-i18next";

export const CoffeeLink = () => {
  const {t} = useTranslation();
  return (
    <a
      href="https://cafecito.app/leanlescano"
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 border-current px-3 py-1 text-base font-bold text-primary-500 dark:text-primary-100 hover:underline underline-offset-4"
    >
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 8h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zm14 1h1a3 3 0 0 1 0 6h-1M6 2v2m4-2v2m4-2v2" />
      </svg>
      {t("Buy me a coffee")}
    </a>
  );
};
