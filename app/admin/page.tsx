import type {Metadata} from "next";

import {createRouteMetadata} from "lib/seo/metadata";

import AdminAccess from "./Access";

export async function generateMetadata(): Promise<Metadata> {
  return createRouteMetadata("admin");
}

export default function Admin() {
  return <AdminAccess />;
}
