import type {Metadata} from "next";
import Link from "next/link";
import React from "react";

import "../styles.scss";
import {createRouteMetadata} from "lib/seo/metadata";

export async function generateMetadata(): Promise<Metadata> {
  return createRouteMetadata("termsOfService");
}

const TermsOfService = () => {
  return (
    <main lang="en" className="about-container">
      <Link className="inline-block py-2 underline underline-offset-4" href="/">
        Back to Click Battle
      </Link>
      <h1>Terms of Service for Click Battle</h1> Welcome to Click Battle!
      <p>
        These Terms of Service (&quot;Terms&quot;) govern your access and use of
        Click Battle (&quot;Game&quot;), a web-based online multiplayer click
        battle game developed by{" "}
        <a href="https://codermount.com" target="_blank" rel="noreferrer">
          CoderMount
        </a>{" "}
        (&quot;we,&quot; &quot;us,&quot; or &quot;our&quot;). By accessing or
        using the Game, you agree to be bound by these Terms.
      </p>
      <h2>1. Age Restrictions</h2>
      <p>
        There are no age restrictions to play the Game. However, we recommend
        parental guidance for younger users.
      </p>
      <h2>2. Account Creation</h2>
      <p>
        You can access the Game as a guest user or create an account using
        Google, X (Twitter) or GitHub. We utilize Firebase Authentication for
        account creation, and we do not store your passwords.
      </p>
      <h2>3. Acceptable Use</h2>
      <p>
        You agree to use the Game for its intended purpose and in accordance
        with these Terms. Prohibited activities include: Using auto-clickers or
        other tools that automate gameplay. Cheating, hacking, or exploiting
        bugs to gain an unfair advantage. Harassing, bullying, or threatening
        other players. Creating multiple accounts or rooms with the intent of
        disrupting gameplay. Uploading inappropriate or offensive content.
      </p>
      <h2>4. Intellectual Property</h2>
      <p>
        Currently, the Game does not contain any intellectual property protected
        by copyright or trademark. However, we reserve all rights to the Game
        itself, including its code, artwork, and design.
      </p>
      <h2>5. Account Termination</h2>
      <p>
        We reserve the right to terminate your account for repeated violations
        of these Terms, cheating, or abusing the Game (e.g., creating excessive
        unused rooms).
      </p>
      <h2>6. Disclaimers</h2>
      <p>
        The Game is provided &quot;as is&quot; without warranty of any kind,
        express or implied. This includes, but is not limited to, warranties of
        merchantability, fitness for a particular purpose, and non-infringement.
        We are not responsible for any data loss or technical problems you may
        experience while playing the Game.
      </p>
      <h2>7. Communication</h2>
      <p>
        Currently, the Game offers no in-game chat or voice communication
        features.
      </p>
      <h2>8. Virtual Goods and Currency</h2>
      <p>
        There are currently no virtual goods or in-game currency available for
        purchase.
      </p>
      <h2>9. User-Generated Content</h2>
      <p>
        Players can choose nicknames and name their rooms. These names can be
        visible to others.
      </p>
      <h2>10. Data Privacy</h2>
      <p>
        We collect user data through Firebase Authentication. If you opt in to
        receive emails, we may store your email preferences and use them to send
        you relevant updates about the Game. You can opt out at any time. The
        collected data may include usernames, login information provided by the
        chosen authentication service (e.g., email address), and gameplay
        activity. This data is used solely to operate and improve the Game. Read
        our{" "}
        <Link className="underline" href="/about/privacy-policy">
          Privacy Policy
        </Link>{" "}
        for details about room history, public scores, analytics and
        advertising.
      </p>
      <h2>11. Updates to the Terms</h2>
      <p>
        We may revise these Terms at any time by posting the updated terms on
        the Game website. Your continued use of the Game after the posting of
        any revised Terms constitutes your acceptance of the revised Terms.
      </p>
      <h2>12. Governing Law</h2>
      <p>
        These Terms shall be governed by and construed in accordance with the
        laws of Argentina without regard to its conflict of law provisions.
      </p>
      <h2>13. Contact Us</h2>
      <p>
        If you have any questions about these Terms, please contact us using the
        form on our home page. By accessing or using the Game, you acknowledge
        that you have read, understood, and agree to be bound by these Terms.
      </p>
    </main>
  );
};

export default TermsOfService;
