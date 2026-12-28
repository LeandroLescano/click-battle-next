import acceptLanguage from "accept-language";
import {createInstance} from "i18next";
import resourcesToBackend from "i18next-resources-to-backend";
import {cookies as getCookies, headers as getHeaders} from "next/headers";
import {cache} from "react";
import {initReactI18next} from "react-i18next/initReactI18next";
import "server-only";

import {fallbackLng, getOptions, languages} from "./settings";

const initServerI18next = async (language: string, ns: string | string[]) => {
  const i18nInstance = createInstance();
  await i18nInstance
    .use(initReactI18next)
    .use(
      resourcesToBackend(
        (language: string, ns: string) =>
          import(`./locales/${language}/${ns}.json`)
      )
    )
    .init(getOptions(language, Array.isArray(ns) ? ns[0] : ns));
  return i18nInstance;
};

acceptLanguage.languages([...languages, "pt"]);

const cookieName = "i18next";

export async function detectLanguage() {
  const cookies = await getCookies();
  // accept-language falls back to English on an unknown tag. A broken
  // cookie must instead defer to the visitor's browser.
  const stored = cookies.get(cookieName)?.value.toLowerCase();
  let language = stored?.match(/^([a-z]{2})(?:-[a-z]{2}|-\d{3})?$/)?.[1];
  if (!language || (!languages.includes(language) && language !== "pt")) {
    // Exclude languages the browser explicitly rejects (quality zero).
    const accepted = (await getHeaders())
      .get("Accept-Language")
      ?.toLowerCase()
      .split(",")
      .filter((range) => !/;\s*q\s*=\s*0(?:\.0*)?\s*$/.test(range))
      .join(",");
    language = acceptLanguage.get(accepted) || fallbackLng;
  }
  // Keep existing Portuguese cookies and the internal translation key.
  return language === "pt" ? "pr" : language;
}

export const getServerTranslations = cache(
  async (ns: string | string[], options: Record<string, string> = {}) => {
    const language = await detectLanguage();
    const i18nextInstance = await initServerI18next(language, ns);
    return {
      t: i18nextInstance.getFixedT(
        language,
        Array.isArray(ns) ? ns[0] : ns,
        options.keyPrefix
      ),
      i18n: i18nextInstance
    };
  }
);
