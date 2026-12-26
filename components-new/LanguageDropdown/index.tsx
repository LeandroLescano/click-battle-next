import {useEffect, useRef, useState} from "react";
import {useTranslation} from "react-i18next";

import {languages} from "i18n/settings";
import ChevronDown from "icons/ChevronDown";

import "./styles.scss";

const names: Record<string, string> = {
  en: "English",
  es: "Español",
  pr: "Português"
};

export const LanguageDropdown = () => {
  const {t, i18n} = useTranslation();
  const current = i18n.resolvedLanguage || i18n.language;
  const [active, setActive] = useState<number | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const open = active !== null;
  const close = () => {
    setActive(null);
    trigger.current?.focus();
  };

  useEffect(() => {
    if (active !== null) options.current[active]?.focus();
  }, [active]);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setActive(null);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  return (
    <div
      ref={container}
      className="relative inline-block w-fit md:min-w-28"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
      }}
      onKeyDown={(event) => {
        const count = languages.length;
        switch (event.key) {
          case "ArrowDown":
            setActive(active === null ? 0 : (active + 1) % count);
            break;
          case "ArrowUp":
            setActive(
              active === null ? count - 1 : (active + count - 1) % count
            );
            break;
          case "Home":
            if (!open) return;
            setActive(0);
            break;
          case "End":
            if (!open) return;
            setActive(count - 1);
            break;
          case "Tab":
            if (open) close();
            return;
          case "Escape":
            if (!open) return;
            close();
            break;
          default:
            return;
        }
        event.stopPropagation();
        event.preventDefault();
      }}
    >
      <button
        type="button"
        ref={trigger}
        onClick={() => setActive(open ? null : 0)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? "language-options" : undefined}
        className="language-menu inline-flex justify-between items-center w-full h-9 md:h-12 rounded-md shadow-sm uppercase text-xs md:text-2xl leading-none font-bold bg-white text-primary-700 dark:bg-primary-400 dark:text-white"
        id="language-menu"
        aria-label={`${t("Language")}, ${names[current]}`}
      >
        <span className="flex items-center gap-3">
          <img src={`/flags/${current}.svg`} alt="" className="flag-img" />
          {current === "pr" ? "pt" : current}
        </span>
        <ChevronDown />
      </button>
      {open && (
        <div
          role="menu"
          id="language-options"
          aria-labelledby="language-menu"
          className="absolute right-0 top-full mt-2 z-[1100] w-36 rounded-md bg-white py-1 shadow-lg ring-1 ring-black/10"
        >
          {languages.map((language, index) => (
            <button
              key={language}
              type="button"
              role="menuitem"
              tabIndex={-1}
              ref={(element) => {
                options.current[index] = element;
              }}
              aria-label={names[language]}
              lang={language === "pr" ? "pt" : language}
              className={`${
                current === language ? "font-bold" : ""
              } flex min-h-10 items-center w-full px-4 py-2 text-base text-gray-700 focus:bg-primary-100 hover:bg-primary-100`}
              onClick={() => {
                close();
                void i18n.changeLanguage(language);
              }}
            >
              <img
                src={`/flags/${language}.svg`}
                alt=""
                className="w-5 h-4 mr-3 object-cover"
              />
              {names[language]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
