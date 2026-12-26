import type {Metadata} from "next";
import {Suspense} from "react";

import {AdsenseScript} from "components-new/CardGameAd/AdsenseScript";
import {GuestHome} from "components-new/GuestHome";
import {createRouteMetadata} from "lib/seo/metadata";

import HomeClientPage from "./page-client";

export async function generateMetadata(): Promise<Metadata> {
  return createRouteMetadata("home");
}

export default function Home() {
  return (
    <>
      <AdsenseScript />
      <Suspense fallback={<GuestHome />}>
        <HomeClientPage />
      </Suspense>
    </>
  );
}
