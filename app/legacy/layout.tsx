import type {Metadata} from "next";
import type {ReactNode} from "react";

import "../../styles/globals.scss";
import "../../styles/styles.scss";
import "../../styles/roomGame.scss";
import "../../styles/index.scss";
import "../../styles/footer.scss";
import "../../styles/about.scss";
import "../../styles/loginButton.scss";

// The root layout already provides the document, Firebase and contexts.
export const metadata: Metadata = {
  robots: {index: false, follow: false}
};

export default function LegacyLayout({children}: {children: ReactNode}) {
  return children;
}
