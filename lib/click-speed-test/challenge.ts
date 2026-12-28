// The URL carries a friendly target, never a score to submit or restore.
// Accept only one short decimal integer. Do not forward other fragments.
export function readClickTarget(hash: string): number | null {
  const match = /^#score=(0|[1-9]\d{0,3})$/.exec(hash);
  return match ? Number(match[1]) : null;
}

export function clickChallengeUrl(origin: string, clicks: number) {
  const fragment = "#score=" + clicks;
  if (readClickTarget(fragment) !== clicks) return null;
  const url = new URL("/click-speed-test", origin);
  url.hash = fragment;
  return url.href;
}
