type RequestSeat = (
  key: string,
  decide: (acquired: boolean) => void | Promise<void>
) => Promise<unknown> | undefined;

const requestInBrowser: RequestSeat = (key, decide) =>
  globalThis.navigator?.locks?.request(key, {ifAvailable: true}, (lock) =>
    decide(!!lock)
  );

// A second Firebase connection must not install another onDisconnect().remove()
// for the first tab's seat. This coordinates tabs of the same origin only.
export function guestTab(
  room: string,
  uid: string,
  occupied: VoidFunction,
  request: RequestSeat = requestInBrowser
) {
  let resume: VoidFunction | undefined;
  let unlock: VoidFunction | undefined;
  let active = false;
  let closed = false;

  function release() {
    closed = true;
    resume = undefined;
    unlock?.();
  }

  function activate() {
    if (closed) return;
    active = true;
    const notify = resume;
    resume = undefined;
    notify?.();
  }

  async function acquire() {
    // Finish applying the initial snapshot before resuming, even if a browser
    // doesn't expose Web Locks or refuses access to origin storage.
    await Promise.resolve();
    if (closed) return;
    try {
      const pending = request(
        "click-battle:guest:" + room + ":" + uid,
        (ok) => {
          if (closed) return;
          if (!ok) {
            release();
            occupied();
            return;
          }
          return new Promise<void>((resolve) => {
            unlock = resolve;
            activate();
          });
        }
      );
      if (pending) {
        await pending;
        return;
      }
    } catch {
      if (closed || active) return;
    }
    // Preserve single-tab play without this browser feature.
    activate();
  }

  function ready(recheck: VoidFunction) {
    if (closed) return false;
    if (active) return true;
    if (!resume) void acquire();
    // Reapply only the latest room state, including any intervening changes.
    resume = recheck;
    return false;
  }

  return {ready, release};
}
