import {createHostSessionId} from "./hostLease";

// A cloned tab inherits sessionStorage. Keep the lease identity in this
// document only so a duplicate or a reload claims a new session atomically.
// Room creation and client-side navigation share the same module instance.
let current: {room: string; owner: string; id: string} | undefined;
export function getHostSession(room: string, owner: string) {
  if (current?.room === room && current.owner === owner) return current.id;
  current = {room, owner, id: createHostSessionId(owner)};
  return current.id;
}
