"use client";

import {useEffect, useState} from "react";

import {handjetFont} from "./fonts";

// This boundary replaces the root layout, so it must work even when the
// dictionaries, providers, global styles or router could not be loaded.
const messages = {
  en: ["We couldn’t load this page.", "Try again", "Back to home"],
  es: ["No pudimos cargar esta página.", "Reintentar", "Volver al inicio"],
  pt: [
    "Não foi possível carregar esta página.",
    "Tentar de novo",
    "Voltar ao início"
  ]
} as const;

export default function GlobalError({
  error
}: {
  error: Error & {digest?: string};
}) {
  const [lang, setLang] = useState<keyof typeof messages>("en");
  useEffect(() => {
    console.error(error);
    const language = navigator.language.toLowerCase().split("-")[0];
    if (language === "es" || language === "pt") setLang(language);
  }, [error]);
  const [title, reload, home] = messages[lang];
  return (
    <html lang={lang}>
      <body
        style={{
          background: "#101c35",
          color: "#fff",
          fontFamily: handjetFont.style.fontFamily,
          fontSize: "1.25rem",
          margin: 0
        }}
      >
        <main
          style={{
            display: "grid",
            minHeight: "100dvh",
            placeItems: "center",
            textAlign: "center"
          }}
        >
          <div style={{padding: 24}}>
            <h1>{title}</h1>
            <button
              type="button"
              style={{
                font: "inherit",
                padding: "14px 20px",
                borderRadius: 6,
                border: 0,
                cursor: "pointer",
                background: "#e1f2ff",
                color: "#101c35"
              }}
              onClick={() => window.location.reload()}
            >
              {reload}
            </button>
            {/* A full document navigation also resets a failed root layout. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              style={{display: "inline-block", color: "white", padding: 16}}
              href="/"
            >
              {home}
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
