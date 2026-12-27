import assert from "node:assert/strict";
import test from "node:test";

import {
  createInvitationUrl,
  createQrInvitationUrl,
  isRoomKey,
  modernRoomPath,
  parseRoomPathSegment,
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

test("a QR contains only a same-origin room path and cannot carry password access", () => {
  const url = new URL(
    "https://example.org/game/safe?pwd=secret&invite=1899999999999&utm_id=private#pwd=secret"
  );
  assert.equal(
    createQrInvitationUrl(url),
    "https://example.org/game/safe?via=qr"
  );
  url.searchParams.set("via", "qr");
  assert.equal(readInvitationPassword(url.searchParams, url.hash, 0), null);
  url.pathname = "//example.net/game/abc";
  for (const link of [createQrInvitationUrl(url), createInvitationUrl(url)])
    assert.equal(new URL(link).origin, url.origin);
});

test("room ids accept old and generated keys while respecting the database byte limit", () => {
  for (const id of [
    "-RhyOr_001",
    "old-room",
    "sala con ñ",
    "ñ".repeat(384),
    "a".repeat(768)
  ])
    assert.equal(isRoomKey(id), true);
  for (const id of [
    "",
    "a.b",
    "a#",
    "a$",
    "a[",
    "a]",
    "a/b",
    "x\n",
    "x\x7f",
    "ñ".repeat(385),
    "a".repeat(769)
  ])
    assert.equal(isRoomKey(id), false);
});

test("only one decoding pass separates a room key from the browser path", () => {
  assert.equal(parseRoomPathSegment("sala%20con%20%C3%B1"), "sala con ñ");
  assert.equal(parseRoomPathSegment("a%252Fb"), "a%2Fb");
  for (const invalid of ["a%5Bb%5D", "a%2Fb", "a%7F", "bad%", "a%00b"])
    assert.equal(parseRoomPathSegment(invalid), null);
});
