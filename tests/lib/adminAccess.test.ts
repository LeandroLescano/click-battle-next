import assert from "node:assert/strict";
import test from "node:test";

import {
  checkAdminAccess,
  configuredAdminEmails,
  type VerifiedSession
} from "../../lib/adminAccess.ts";

const list = ["staff@example.invalid"];
const request = (bearer?: string) =>
  new Request("http://localhost/api/admin/session", {
    method: "POST",
    headers: bearer ? {Authorization: bearer} : {}
  });
test("admin gate requires a verified session, returns no personal data and refuses caching", async () => {
  let calls = 0;
  for (const value of [
    undefined,
    "Basic guest",
    "Bearer bad token",
    "Bearer"
  ]) {
    const res = await checkAdminAccess(
      request(value),
      async () => {
        calls++;
        return {clickBattleAdmin: true};
      },
      list
    );
    assert.equal(res.status, 401);
    assert.equal(await res.text(), "");
    assert.match(res.headers.get("cache-control") ?? "", /no-store/);
  }
  assert.equal(calls, 0);
  const res = await checkAdminAccess(
    request("Bearer expired"),
    async () => {
      throw new Error("expired");
    },
    list
  );
  assert.equal(res.status, 401);
});
test("admin access accepts only a trusted boolean claim or a verified allowlisted email", async () => {
  const check = async (session: VerifiedSession, allow = list) => {
    const res = await checkAdminAccess(
      request("Bearer demo"),
      async (token) => {
        assert.equal(token, "demo");
        return session;
      },
      allow
    );
    assert.equal(await res.text(), "");
    return res.status;
  };
  assert.equal(await check({}), 403);
  assert.equal(await check({email: list[0]}), 403);
  assert.equal(
    await check({email: "other@example.invalid", email_verified: true}),
    403
  );
  assert.equal(await check({email: list[0], email_verified: true}, []), 403);
  assert.equal(await check({clickBattleAdmin: "true"}), 403);
  assert.equal(
    await check({email: "Staff@example.invalid", email_verified: true}),
    204
  );
  assert.equal(await check({clickBattleAdmin: true}, []), 204);
});

test("only explicitly configured operator addresses are accepted during migration", () => {
  assert.deepEqual(configuredAdminEmails(undefined), []);
  assert.deepEqual(configuredAdminEmails("  , , "), []);
  assert.deepEqual(
    configuredAdminEmails("  Staff@example.invalid , ,LEAD@example.invalid "),
    ["staff@example.invalid", "lead@example.invalid"]
  );
});
