import {SITE_NAME} from "lib/seo/config";
import type {SeoRouteDefinition} from "lib/seo/routes";

const locales: Record<string, string> = {
  en: "en_US",
  es: "es_AR",
  pr: "pt_BR"
};

export const openGraphLocale = (language: string) =>
  locales[language] ?? locales.en;

export function localizeRoute(
  route: SeoRouteDefinition,
  translate: (value: string) => string
) {
  const routeTitle = translate(route.title);
  const title = route.fullTitle
    ? translate(route.fullTitle)
    : routeTitle === SITE_NAME
      ? routeTitle
      : `${routeTitle} | ${SITE_NAME}`;
  return {routeTitle, title, description: translate(route.description)};
}
