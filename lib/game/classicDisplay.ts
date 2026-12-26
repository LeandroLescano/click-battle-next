// Keep just the most recent standings for this tab. A guest disconnect removes
// their RTDB row. Rejoining with zero clicks must not rewrite the last result.
// Never use this cache to grant access, publish scores or write to a profile.
const KEY = "clickbattle:last-classic-result";

type Standing = {username: string; clicks?: number};
type Display = {localPosition: number; results: Standing[]};

export function saveDisplay(round: string, {localPosition, results}: Display) {
  try {
    const rows = results.map(({username, clicks}) => ({
      username,
      clicks: clicks ?? 0
    }));
    sessionStorage.setItem(
      KEY,
      JSON.stringify({round, localPosition, results: rows})
    );
  } catch {
    // A quota error or disabled storage must not stop the round.
  }
}

export function readDisplay(round: string): Display | undefined {
  try {
    const data = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (
      data?.round !== round ||
      !Array.isArray(data.results) ||
      !Number.isInteger(data.localPosition) ||
      data.localPosition < 1 ||
      data.localPosition > data.results.length ||
      !data.results.every(
        (entry: Standing) =>
          typeof entry?.username === "string" && Number.isFinite(entry.clicks)
      )
    )
      return;
    return {localPosition: data.localPosition, results: data.results};
  } catch {
    return;
  }
}
