import {getAuth} from "firebase-admin/auth";

import {checkAdminAccess} from "lib/adminAccess";
import {customInitApp} from "lib/firebase-admin-config";

// Used only until administrators have project-issued claims. Configure the
// server variable to override the old list or set it empty to rely on claims.
const ALLOWED_EMAILS = [
  "tatilescano11@gmail.com",
  "leandrolescano11@gmail.com"
];

export async function POST(request: Request) {
  const addresses =
    process.env.CLICK_BATTLE_ADMIN_EMAILS?.split(",").map((value) =>
      value.trim().toLowerCase()
    ) ?? ALLOWED_EMAILS;
  return checkAdminAccess(
    request,
    async (token) => {
      customInitApp();
      return getAuth().verifyIdToken(token);
    },
    addresses
  );
}
