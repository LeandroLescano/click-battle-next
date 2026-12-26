import {useSyncExternalStore} from "react";

const subscribe = () => () => {};
const client = () => true;
const server = () => false;

// Server-rendered controls that need JS must not appear usable while the
// page bundle is still loading. Client-side navigations are ready immediately.
export const useHydrated = () =>
  useSyncExternalStore(subscribe, client, server);
