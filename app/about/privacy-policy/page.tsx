import type {Metadata} from "next";
import Link from "next/link";
import React from "react";

import "../styles.scss";
import {createRouteMetadata} from "lib/seo/metadata";

export async function generateMetadata(): Promise<Metadata> {
  return createRouteMetadata("privacyPolicy");
}

const PrivacyPolicy = () => {
  return (
    <main lang="en" className="about-container">
      <Link className="inline-block py-2 underline underline-offset-4" href="/">
        Back to Click Battle
      </Link>
      <h1>Privacy Policy</h1>
      <h2>Effective date:</h2>
      <p>16/03/2024</p>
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
        <li>Username (chosen by the user)</li>
        <li>
          Session data stored in browser cookies or local storage (may include a
          session ID)
        </li>
      </ul>
      <h3>Registered users (via Firebase Authentication):</h3>
      <ul>
        <li>Email address (if using email/password sign-in)</li>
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
      <h2>Information sharing</h2>
      <p>
        We share your information with Firebase, a service by Google, which
        stores the data in a database. Currently, the database location is
        [Turso] (this may change).
      </p>
      <h2>Data storage</h2>
      <h3>Guest user data:</h3>
      <p>
        We store session data and user-selected usernames in your browser&apos;s
        cookies or local storage. We do not store guest user data in a
        persistent database at this time.
      </p>
      <h3>Registered user data:</h3>
      <p>
        Firebase Authentication securely stores registered user data (including
        email address, if applicable).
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
        using the form in our home page.
      </p>
    </main>
  );
};

export default PrivacyPolicy;
