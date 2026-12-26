import assert from "node:assert/strict";
import test from "node:test";

import {
  createInvitationUrl,
  modernRoomPath,
  readInvitationPassword
} from "../../lib/game/invitation.ts";

const location = new URL("https://example.org/game/test?stale=yes&pwd=old#old");
test("the private part of a new link stays out of the HTTP request", () => {
  const url = new URL(createInvitationUrl(location, "abc+%?=&", 0));
  assert.equal(url.pathname + url.search, "/game/test?invite=300000");
  assert.equal(
    readInvitationPassword(url.searchParams, url.hash, 1),
    "abc+%?=&"
  );
  assert.equal(new URL(createInvitationUrl(location, null, 0)).hash, "");
});
test("previous links work and expired or malformed timestamps require manual entry", () => {
  const old = new URLSearchParams("invite=1100&pwd=existing");
  assert.equal(readInvitationPassword(old, "", 1000), "existing");
  assert.equal(readInvitationPassword(old, "", 1100), null);
  assert.equal(readInvitationPassword(old, "#pwd=new", 1200), null);
  for (const invalid of ["", "abc", "Infinity", "NaN", "-1"]) {
    assert.equal(
      readInvitationPassword(
        new URLSearchParams({invite: invalid, pwd: "test"}),
        "",
        1
      ),
      null
    );
  }
  assert.equal(
    readInvitationPassword(new URLSearchParams("pwd=existing"), "", 1000),
    "existing"
  );
  assert.equal(
    readInvitationPassword(new URLSearchParams("invite=5000"), "", 1000),
    null
  );
});

test("an old link forwards the original expiry without repeating credentials in the new request", () => {
  const old = new URL(
    "https://example.org/legacy/game/test?pwd=abc%2B&invite=100"
  );
  assert.equal(modernRoomPath("test", old), "/game/test?invite=100#pwd=abc%2B");
  old.hash = "#pwd=new";
  assert.equal(modernRoomPath("test", old), "/game/test?invite=100#pwd=new");
  assert.equal(modernRoomPath("other", {search: "", hash: ""}), "/game/other");
});
