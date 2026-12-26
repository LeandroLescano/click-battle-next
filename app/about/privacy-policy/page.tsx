import type {Metadata} from "next";
import Link from "next/link";
import React from "react";

import "../styles.scss";
import {detectLanguage} from "i18n/server";
import {createRouteMetadata} from "lib/seo/metadata";

export async function generateMetadata(): Promise<Metadata> {
  return createRouteMetadata("privacyPolicy");
}

const summary = {
  es: {
    language: "es",
    back: "Volver a Click Battle",
    title: "Tus datos al jugar",
    text: "Elegí un apodo. Otras personas pueden ver los nombres de jugadores y salas. Firebase guarda actividad y resultados incluso si jugás como invitado. Si ganás en Reaction, tu nombre y tu tiempo solo se suman al ranking público cuando elegís compartirlos. Desmarcar la opción afecta a las próximas rondas.",
    details:
      "Usamos cookies y almacenamiento del navegador para la sesión y las preferencias. Google puede usar datos de navegación para medir el uso del sitio y mostrar anuncios. Podés ajustar la personalización en Google.",
    settings: "Configurar mis anuncios",
    more: "Política completa en inglés"
  },
  pr: {
    language: "pt",
    back: "Voltar ao Click Battle",
    title: "Seus dados no jogo",
    text: "Escolha um apelido. Outras pessoas podem ver os nomes dos jogadores e das salas. O Firebase salva atividades e resultados mesmo se você jogar como visitante. Se você vencer no Reaction, seu nome e seu tempo só entram no ranking público quando optar por compartilhá-los. Desmarcar a opção afeta as próximas rodadas.",
    details:
      "Usamos cookies e armazenamento do navegador para a sessão e as preferências. O Google pode usar dados de navegação para medir o uso do site e exibir anúncios. Você pode ajustar a personalização no Google.",
    settings: "Configurar meus anúncios",
    more: "Política completa em inglês"
  }
};
const adSettings = "https://myadcenter.google.com/";
const PrivacyPolicy = async () => {
  const language = await detectLanguage();
  const intro =
    language === "es" || language === "pr" ? summary[language] : null;
  return (
    <main lang="en" className="about-container">
      <Link
        lang={intro?.language ?? "en"}
        className="inline-block py-2 underline underline-offset-4"
        href="/"
      >
        {intro?.back ?? "Back to Click Battle"}
      </Link>
      {intro && (
        <section
          lang={intro.language}
          className="my-4 rounded-xl border border-primary-300 p-4"
        >
          <h1>{intro.title}</h1>
          <p>{intro.text}</p>
          <p className="mt-3">{intro.details}</p>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
            <a className="underline" href={adSettings}>
              {intro.settings}
            </a>
            <a className="underline" href="#policy">
              {intro.more}
            </a>
          </p>
        </section>
      )}
      {intro ? (
        <h2 id="policy">Privacy Policy</h2>
      ) : (
        <h1 id="policy">Privacy Policy</h1>
      )}
      <p>Original effective date · 16 March 2024</p>
      <h2>Introduction</h2>
      <p>
        This Privacy Policy describes how Click Battle (&quot;we,&quot;
        &quot;us,&quot; or &quot;our&quot;) collects, uses, and discloses your
        information when you use our online multiplayer web game (the
        &quot;Service&quot;).
      </p>
      <h2>Information we collect</h2>
      <h3>Guest Users:</h3>
      <ul>
        <li>Device details (limited to what the browser provides)</li>
        <li>Browser data (limited to what the browser provides)</li>
        <li>
          Chosen nickname, anonymous account ID, room activity and results
        </li>
        <li>
          Session data stored in browser cookies or local storage (may include a
          session ID)
        </li>
      </ul>
      <h3>Registered users (via Firebase Authentication):</h3>
      <ul>
        <li>
          Account identifier and email address when provided by your sign-in
          provider
        </li>
        <li>Email preferences (only if the user opts in)</li>
        <li>Device details (limited to what the browser provides)</li>
        <li>Browser data (limited to what the browser provides)</li>
        <li>Username (chosen by the user)</li>
        <li>Gameplay data (for analytics)</li>
      </ul>
      <h2>Use of information</h2>
      <p>We use the information we collect for the following purposes:</p>
      <ul>
        <li>To operate and improve the Service</li>
        <li>To provide customer support</li>
        <li>To personalize your experience</li>
        <li>To analyze how the Service is used</li>
        <li>To prevent or detect fraud or misuse of the Service</li>
        <li>
          To send emails about updates or important notifications, but only if
          you have opted in. You can opt out at any time.
        </li>
      </ul>
      <h2>Who can see your name and scores</h2>
      <p>
        Other players can see nicknames and room names. Choose a nickname and
        avoid personal information in room names. The public Speed ranking shows
        saved account nicknames, clicks per second and test duration. The public
        Reaction ranking can show a winning nickname, reaction time and win
        count. In the Reaction lobby or between rounds you can choose to publish
        upcoming wins for that room. Sharing is off by default. Changing it does
        not withdraw earlier results or remove the result shown in the room.
      </p>
      <h2>Data storage and service providers</h2>
      <p>
        Your browser stores session information, preferences and some recent
        game state. We use{" "}
        <a
          className="underline"
          href="https://firebase.google.com/support/privacy"
        >
          Google Firebase
        </a>{" "}
        for authentication, rooms, settings and statistics. Guests receive an
        anonymous account ID. Room history can include the host nickname, room
        name, player counts, timestamps, scores and winning nicknames even in
        guest games. Room history can remain after a room closes. Clearing local
        data does not delete server records.
      </p>
      <p className="mt-3">
        We use Analytics to understand visits and game events. Error reports and
        diagnostic data can be processed by Sentry when monitoring is enabled.
        If you send a message through the contact form, we use your account and
        message to handle the request.
      </p>
      <h2>Advertising and cookies</h2>
      <p>
        Google AdSense and other advertising partners may use cookies to select
        ads based on visits to Click Battle and other websites. Google and its
        partners may use information such as the address of the page you visit,
        browser and device information, identifiers and IP address to deliver
        and measure ads. Learn{" "}
        <a
          className="underline"
          href="https://policies.google.com/technologies/partner-sites"
        >
          how Google uses partner data
        </a>
        .
      </p>
      <p className="mt-3">
        You can turn off Google ad personalization in{" "}
        <a className="underline" href={adSettings}>
          My Ad Center
        </a>
        . Other vendors may offer their own controls or participate in{" "}
        <a className="underline" href="https://optout.aboutads.info/">
          AdChoices
        </a>
        . Your browser also provides controls for cookies and local storage.
      </p>
      <h2>Data retention</h2>
      <p>
        We retain your information for as long as necessary to provide the
        Service and fulfill the purposes described in this Privacy Policy. We
        will also retain and use your information to the extent necessary to
        comply with our legal obligations, resolve disputes, and enforce our
        agreements.
      </p>
      <h2>Your choices</h2>
      <p>
        You can choose whether to receive emails from us regarding updates and
        important notifications. You can opt in or out at any time through your
        account settings.
      </p>
      <h2>Children&apos;s privacy</h2>
      <p>
        We do not knowingly collect information from children under the age of
        13. If you are a parent or guardian and you believe your child has
        provided us with information, please contact us. If we become aware that
        we have collected information from a child under the age of 13, we will
        take steps to delete that information.
      </p>
      <h2>Security</h2>
      <p>
        We take reasonable security measures to protect your information from
        unauthorized access, disclosure, alteration, or destruction. However, no
        internet transmission or electronic storage is ever completely secure.
      </p>
      <h2>Changes to this privacy policy</h2>
      <p>
        We may update this Privacy Policy from time to time. We will notify you
        of any changes by posting the new Privacy Policy on the Service.
      </p>
      <h2>Contact us</h2>
      <p>
        If you have any questions about this Privacy Policy, please contact us
        using <Link href="/">Contact on our home page</Link>.
      </p>
    </main>
  );
};

export default PrivacyPolicy;
