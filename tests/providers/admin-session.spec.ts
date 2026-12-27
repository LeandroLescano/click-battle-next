import {randomUUID} from "node:crypto";

import {restrictToLocalEmulators} from "../e2e/auth.utils";
import {expect, getTestAdminAuth, test} from "../e2e/fixtures";

test("disabling an operator immediately denies the same session on its next check", async ({
  baseURL,
  page,
  request
}) => {
  await restrictToLocalEmulators(page, baseURL);
  const auth = getTestAdminAuth();
  const email = randomUUID() + "@example.invalid";
  const password = randomUUID();
  const {uid} = await auth.createUser({email, password});
  try {
    await auth.setCustomUserClaims(uid, {clickBattleAdmin: true});
    const login = await request.post(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-click-battle-offline",
      {
        data: {email, password, returnSecureToken: true},
        maxRedirects: 0
      }
    );
    expect(login.status()).toBe(200);
    const {idToken} = (await login.json()) as {idToken: string};
    const check = async () => {
      const response = await request.post("/api/admin/session", {
        headers: {Authorization: "Bearer " + idToken},
        maxRedirects: 0
      });
      expect(response.headers()["cache-control"]).toContain("no-store");
      expect(await response.text()).toBe("");
      return response.status();
    };
    expect(await check()).toBe(204);
    await auth.updateUser(uid, {disabled: true});
    expect(await check()).toBe(401);
  } finally {
    await auth.deleteUser(uid);
  }
});
