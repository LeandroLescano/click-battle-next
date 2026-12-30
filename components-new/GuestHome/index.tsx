"use client";

import Image from "next/image";
import Link from "next/link";
import {useTranslation} from "react-i18next";

import {CoffeeLink} from "components-new/CoffeeLink";
import {LanguageDropdown} from "components-new/LanguageDropdown";
import {EntryOptions} from "components-new/LoginModal/EntryOptions";
import {trackEvent} from "services/analytics";

import "./styles.scss";

export function GuestHome() {
  const {t} = useTranslation();
  return (
    <main className="guest-home">
      <header className="guest-top">
        <nav aria-label={t("Explore Click Battle")}>
          <Link
            href="/click-speed-test"
            className="guest-test"
            prefetch={false}
            onClick={() => trackEvent("solo_test_open", {entry_point: "lobby"})}
          >
            <Image
              src="/img-pointer.png"
              unoptimized
              width={20}
              height={26}
              alt=""
              className="-rotate-12"
            />
            {t("Try the Click Speed Test")}
          </Link>
          <span className="guest-guides">
            <Link href="/how-to-play" prefetch={false}>
              {t("How to play")}
            </Link>
            <Link href="/ranking" prefetch={false}>
              {t("Ranking")}
            </Link>
          </span>
        </nav>
        <LanguageDropdown />
      </header>
      <section className="guest-stage">
        <div className="guest-brand">
          <h1 className="font-tiny5">Click Battle!</h1>
          <picture>
            {/* A distinct URL lets WebKit refresh the SVG on a theme change. */}
            <source
              media="(prefers-color-scheme: dark)"
              srcSet="/logo/logo.svg?dark#impact"
            />
            <Image
              alt=""
              src="/logo/logo.svg"
              unoptimized
              width={280}
              height={283}
              loading="eager"
              fetchPriority="high"
            />
          </picture>
          <p>
            {t(
              "Create a room, share its link and play Speed Battle or Reaction Battle with friends."
            )}
          </p>
        </div>
        <section className="guest-entry" aria-labelledby="guest-heading">
          <h2 id="guest-heading">{t("Play as a guest")}</h2>
          <EntryOptions entry="lobby" />
          <noscript>{t("Enable JavaScript to join a room.")}</noscript>
        </section>
      </section>
      <footer className="guest-footer safe-area-bottom">
        <CoffeeLink />
        <div>
          <Link href="/about/privacy-policy" prefetch={false}>
            {t("Privacy Policy")}
          </Link>
          <Link href="/about/terms-of-service" prefetch={false}>
            {t("Terms of Service")}
          </Link>
        </div>
      </footer>
    </main>
  );
}
