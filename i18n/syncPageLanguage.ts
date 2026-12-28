import {localizeRoute, openGraphLocale} from "lib/seo/localized";
import {SEO_ROUTES} from "lib/seo/routes";

// Update only existing translated tags. Refreshing the entire route here
// can replace the guest form while someone is typing.
export function syncPageLanguage(
  path: string,
  language: string,
  translate: (value: string) => string
) {
  document.documentElement.lang = language === "pr" ? "pt" : language;
  const route = /^\/game\/[^/]+$/.test(path)
    ? SEO_ROUTES.gameRoom
    : Object.values(SEO_ROUTES).find((item) => item.path === path);
  if (!route) return;
  const {title, description} = localizeRoute(route, translate);
  if (document.title !== title) document.title = title;
  const update = (selector: string, text: string) => {
    document.head
      .querySelectorAll<HTMLMetaElement>(selector)
      .forEach((meta) => {
        if (meta.content !== text) meta.content = text;
      });
  };
  update('meta[property="og:locale"]', openGraphLocale(language));
  update('meta[property="og:title"], meta[name="twitter:title"]', title);
  update(
    'meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]',
    description
  );
}
