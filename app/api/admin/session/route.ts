import {getAuth} from "firebase-admin/auth";

import {checkAdminAccess, configuredAdminEmails} from "lib/adminAccess";
import {customInitApp} from "lib/firebase-admin-config";

export async function POST(request: Request) {
  return checkAdminAccess(
    request,
    async (token) => {
      customInitApp();
      return getAuth().verifyIdToken(token, true);
    },
    configuredAdminEmails(process.env.CLICK_BATTLE_ADMIN_EMAILS)
  );
}
