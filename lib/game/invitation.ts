const INVITE_WINDOW_MS = 5 * 60 * 1000;

export function createInvitationUrl(
  location: Pick<Location, "pathname" | "origin">,
  password?: string | null,
  now = Date.now()
) {
  const url = new URL(location.pathname, location.origin);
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
