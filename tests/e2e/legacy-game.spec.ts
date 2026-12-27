import {expect, test} from "@playwright/test";

test("old game links use the current room without sending a legacy password twice", async ({
  request,
  baseURL
}) => {
  for (const [from, to] of [
    [
      "/legacy/game/room-A?invite=123&pwd=a%2Bb",
      "/game/room-A?invite=123#pwd=a%2Bb"
    ],
    [
      "/legacy/game/room-A?pwd=first&pwd=second&invite=123",
      "/game/room-A?invite=123#pwd=first"
    ],
    ["/legacy/game/room-B?via=qr", "/game/room-B?via=qr"],
    ["/legacy/game/test?utm_source=club", "/game/test?utm_source=club"]
  ]) {
    const res = await request.get(from, {maxRedirects: 0});
    expect(res.status()).toBe(307);
    expect(new URL(res.headers().location, baseURL).href).toBe(
      new URL(to, baseURL).href
    );
    expect(res.headers()["referrer-policy"]).toBe("no-referrer");
    expect(res.headers()["cache-control"]).toContain("no-store");
    expect(res.headers()["x-robots-tag"]).toContain("noindex");
  }
});
test("both game routes reject malformed room keys before connecting", async ({
  request
}) => {
  for (const base of ["/game/", "/legacy/game/"]) {
    for (const key of ["a.b", "a%5Bb%5D", "a%2Fb", "a".repeat(769)]) {
      const res = await request.get(base + key, {maxRedirects: 0});
      expect(res.status(), base + key.slice(0, 10)).toBe(404);
    }
  }
});
