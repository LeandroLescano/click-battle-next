// Check the decoded path segment before mounting Firebase subscriptions.
// https://firebase.google.com/docs/database/usage/limits
export function isRoomKey(id: string) {
  if (!id || id.length > 768 || /[.#$[\]/]/.test(id)) return false;
  const bytes = new TextEncoder().encode(id);
  return bytes.length <= 768 && bytes.every((b) => b > 31 && b !== 127);
}

// The App Router encodes segment params in page components. Route handlers
// already receive the decoded key and must not decode it a second time.
export function parseRoomPathSegment(segment: string) {
  try {
    const id = decodeURIComponent(segment);
    return isRoomKey(id) ? id : null;
  } catch {
    return null;
  }
}

const INVITE_WINDOW_MS = 5 * 60 * 1000;

function roomUrl({origin, pathname}: Pick<Location, "pathname" | "origin">) {
  const url = new URL(origin);
  url.pathname = pathname;
  return url;
}

// Only a route and fixed attribution. A QR may stay on screen indefinitely.
export function createQrInvitationUrl(
  location: Pick<Location, "pathname" | "origin">
) {
  const url = roomUrl(location);
  url.searchParams.set("via", "qr");
  return url.href;
}

export function createInvitationUrl(
  location: Pick<Location, "pathname" | "origin">,
  password?: string | null,
  now = Date.now()
) {
  const url = roomUrl(location);
  url.searchParams.set("invite", String(now + INVITE_WINDOW_MS));
  // The fragment is consumed in the browser. Do not put a credential into
  // HTTP request targets, access logs or referrers on newly shared links.
  if (password) url.hash = new URLSearchParams({pwd: password}).toString();
  return url.href;
}

export function readInvitationPassword(
  query: Pick<URLSearchParams, "get">,
  fragment: string,
  now = Date.now()
) {
  if (query.get("via") === "qr") return null;
  const until = query.get("invite");
  if (until !== null) {
    const expiry = Number(until);
    // Expired invitations fall back to the normal password prompt. This
    // client check is a convenience, not a server-side authorization rule.
    if (!Number.isSafeInteger(expiry) || expiry <= now) return null;
  }
  const params = new URLSearchParams(fragment.replace(/^#/, ""));
  return params.get("pwd") ?? query.get("pwd");
}

// A legacy query is already visible on the first request. Avoid sending
// its credential a second time on navigation to the current room.
export function modernRoomPath(
  id: string,
  location: Pick<Location, "search" | "hash">
) {
  const query = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.replace(/^#/, ""));
  const old = query.get("pwd");
  query.delete("pwd");
  if (old && !fragment.has("pwd")) fragment.set("pwd", old);
  return (
    "/game/" +
    encodeURIComponent(id) +
    (query.size ? "?" + query : "") +
    (fragment.size ? "#" + fragment : "")
  );
}
