import Image from "next/image";
import {useEffect, useId, useRef, useState} from "react";
import {useTranslation} from "react-i18next";

import {useHydrated} from "hooks/useHydrated";
import {languages} from "i18n/settings";
import ChevronDown from "icons/ChevronDown";

import "./styles.scss";

const names: Record<string, string> = {
  en: "English",
  es: "Español",
  pr: "Português"
};

export const LanguageDropdown = () => {
  const menuId = useId();
  const triggerId = useId();
  const {t, i18n} = useTranslation();
  const hydrated = useHydrated();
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

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const count = languages.length;
    switch (event.key) {
      case "ArrowDown":
        setActive(active === null ? 0 : (active + 1) % count);
        break;
      case "ArrowUp":
        setActive(active === null ? count - 1 : (active + count - 1) % count);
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
  };
  return (
    <div
      ref={container}
      className="relative inline-block w-fit md:min-w-28"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
      }}
    >
      <button
        disabled={!hydrated}
        type="button"
        ref={trigger}
        onKeyDown={onKeyDown}
        onClick={() => setActive(open ? null : 0)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="language-menu inline-flex justify-between items-center w-full h-11 md:h-12 rounded-md shadow-sm uppercase text-base md:text-2xl leading-none font-bold bg-white text-primary-700 dark:bg-primary-400 dark:text-white"
        id={triggerId}
        aria-label={`${t("Language")}, ${names[current]}`}
      >
        <span className="flex items-center gap-3">
          <Image
            src={`/flags/${current}.svg`}
            alt=""
            width={36}
            height={26}
            className="flag-img"
          />
          {current === "pr" ? "pt" : current}
        </span>
        <ChevronDown />
      </button>
      {open && (
        <div
          role="menu"
          id={menuId}
          aria-labelledby={triggerId}
          className="absolute right-0 top-full mt-2 z-[1100] w-36 max-w-[calc(100vw-2.5rem)] rounded-md bg-white py-1 shadow-lg ring-1 ring-black/10"
        >
          {languages.map((language, index) => (
            <button
              key={language}
              type="button"
              role="menuitem"
              onKeyDown={onKeyDown}
              tabIndex={-1}
              ref={(element) => {
                options.current[index] = element;
              }}
              aria-label={names[language]}
              lang={language === "pr" ? "pt" : language}
              className={`${
                current === language ? "font-bold" : ""
              } flex min-h-11 items-center w-full px-[min(1rem,4vw)] py-2 text-lg [overflow-wrap:anywhere] text-gray-700 focus:bg-primary-100 hover:bg-primary-100`}
              onClick={() => {
                close();
                void i18n.changeLanguage(language);
              }}
            >
              <Image
                src={`/flags/${language}.svg`}
                alt=""
                width={20}
                height={16}
                className="w-5 h-4 mr-[min(0.75rem,3vw)] object-cover"
              />
              {names[language]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
