import assert from "node:assert/strict";
import test from "node:test";

import {assessRoomLifecycle} from "../../lib/game/hostPresence.ts";
import {lobbySignals} from "../../lib/game/lobbySignals.ts";

const room = (sessionId: string) => ({
  hostLease: {ownerId: "a", claimedAt: 3, lastRenewedAt: 6, sessionId}
});

function setup() {
  let updates = 0;
  let failures = 0;
  const opened: Array<{
    path: string;
    receive: (raw: unknown) => void;
    fail: () => void;
    stopped: boolean;
  }> = [];
  const tracker = lobbySignals(
    (key, id, receive, fail) => {
      const watch = {path: key + "/" + id, receive, fail, stopped: false};
      opened.push(watch);
      return () => {
        watch.stopped = true;
      };
    },
    () => {
      updates++;
    },
    () => {
      failures++;
    }
  );
  return {tracker, opened, updates: () => updates, failures: () => failures};
}

test("only active sessions need watchers, even when the first signal is empty", async () => {
  const {tracker, opened, updates} = setup();
  tracker.sync(null);
  tracker.sync({
    old: {created: 10},
    closing: {...room("s"), cleanupTombstone: {version: 1, closedAt: 1}},
    invalid: room("a/b")
  });
  assert.equal(opened.length, 0);
  tracker.sync({current: room("s")});
  assert.equal(tracker.ready("current"), false);
  assert.equal(tracker.ready("old"), true);
  tracker.sync({current: {...room("s"), status: "playing"}});
  assert.deepEqual(
    opened.map((w) => w.path),
    ["current/s"]
  );
  opened[0].receive(null);
  assert.equal(tracker.ready("current"), true);
  await Promise.resolve();
  assert.equal(updates(), 1);
  tracker.sync(null);
  assert.ok(opened[0].stopped);
  tracker.close();
});

test("a new lease replaces the old signal and rejects late values and failures", async () => {
  const {tracker, opened, updates, failures} = setup();
  tracker.sync({key: room("one"), other: room("two")});
  opened[0].receive({disconnectedAt: 8});
  opened[1].receive({disconnectedAt: 9});
  await Promise.resolve();
  assert.equal(updates(), 1);
  assert.equal(tracker.values.key.one.disconnectedAt, 8);
  tracker.sync({key: room("three"), other: room("two")});
  assert.ok(opened[0].stopped);
  assert.ok(!opened[1].stopped);
  opened[0].receive({disconnectedAt: 10});
  opened[0].fail();
  assert.equal(tracker.values.key, undefined);
  assert.equal(tracker.ready("key"), false);
  assert.equal(failures(), 0);
  opened[2].receive({disconnectedAt: 12});
  opened[1].receive(null);
  await Promise.resolve();
  assert.equal(updates(), 2);
  assert.equal(tracker.values.other, undefined);
  assert.equal(tracker.ready("key"), true);
  opened[2].fail();
  assert.equal(failures(), 1);
  tracker.close();
  assert.ok(opened.every((e) => e.stopped));
  assert.equal(tracker.ready("key"), false);
});

test("closing during a burst cancels pending renders and ignores stale callbacks", async () => {
  const {tracker, opened, updates, failures} = setup();
  tracker.sync({current: room("same")});
  opened[0].receive({disconnectedAt: 10});
  tracker.close();
  opened[0].fail();
  opened[0].receive({disconnectedAt: 14});
  tracker.sync({current: room("other")});
  await Promise.resolve();
  assert.equal(updates(), 0);
  assert.equal(failures(), 0);
  assert.equal(opened.length, 1);
  assert.deepEqual(Object.keys(tracker.values), []);
});

test("the expiry review honors a later disconnect and a renewed session", () => {
  const current = room("record");
  const signal = {disconnectedAt: 85_000};
  const now = 90_006;
  assert.equal(assessRoomLifecycle(current, now).mayDelete, true);
  assert.equal(
    assessRoomLifecycle({...current, hostDisconnectSignal: signal}, now)
      .cleanupAt,
    115_000
  );
  const renewed = {...current.hostLease, lastRenewedAt: 90_000};
  assert.equal(
    assessRoomLifecycle({hostLease: renewed, hostDisconnectSignal: signal}, now)
      .state,
    "active"
  );
  assert.equal(
    assessRoomLifecycle({created: 0, hostLease: {}}, now * 1000).cleanupAt,
    null
  );
});
