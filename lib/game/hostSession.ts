import {createHostSessionId} from "./hostLease";

// sessionStorage is per tab and can be denied. A quota error after saving
// a room must not look like a failed creation and lead to a duplicate.
let current: {room: string; owner: string; id: string} | undefined;
export function getHostSession(room: string, owner: string) {
  if (current?.room === room && current.owner === owner) return current.id;
  const key = "host-room-session:" + room;
  let id;
  try {
    const saved = sessionStorage.getItem(key);
    if (saved?.startsWith(owner + "-")) id = saved;
  } catch {
    // The current tab can continue in memory.
  }
  if (!id) {
    id = createHostSessionId(owner);
    try {
      sessionStorage.setItem(key, id);
    } catch {
      // Room ownership is checked by Firebase, independent of local storage.
    }
  }
  current = {room, owner, id};
  return id;
}
