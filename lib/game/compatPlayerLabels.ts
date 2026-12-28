// Mirrors core/src/playerLabels.ts while the deployed package is 1.3.0.
type RoomPlayer = {key?: string | null; username: string};

function comparable(name: string) {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Display-only labels for colliding names in the current roster. Always target
 * the original key for room actions. Never persist the labels as profile names.
 */
export function getDuplicatePlayerLabels(
  players: readonly RoomPlayer[]
): ReadonlyMap<string, string> {
  const groups = new Map<string, Map<string, string>>();
  players.forEach(({key, username}) => {
    if (!key) return;
    const name = comparable(username);
    if (!name) return;
    const group = groups.get(name) ?? new Map<string, string>();
    group.set(key, username);
    groups.set(name, group);
  });

  const labels = new Map<string, string>();
  groups.forEach((group) => {
    if (group.size < 2) return;
    // A score change can reorder the list. Sort keys without locale collation.
    let index = 0;
    Array.from(group.keys())
      .sort()
      .forEach((key) => {
        let label: string;
        do {
          const tag = index < 26 ? String.fromCharCode(65 + index) : index + 1;
          index++;
          label = `[${tag}] ${group.get(key)!}`;
        } while (groups.has(comparable(label)));
        labels.set(key, label);
      });
  });
  return labels;
}
