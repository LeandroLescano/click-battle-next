import assert from "node:assert/strict";
import test from "node:test";

import {guestTab} from "../../lib/game/guestTab.ts";

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const unexpected = () => assert.fail("Unexpected callback");

test("a guest only resumes the latest snapshot and releases on teardown", async () => {
  let calls = 0;
  let opened = 0;
  let released = 0;
  const tab = guestTab("A", "guest", unexpected, async (key, decide) => {
    assert.equal(key, "click-battle:guest:A:guest");
    calls++;
    await decide(true);
    released++;
  });
  assert.equal(tab.ready(unexpected), false);
  assert.equal(
    tab.ready(() => {
      opened++;
    }),
    false
  );
  await flush();
  assert.equal(tab.ready(unexpected), true);
  assert.deepEqual(
    {calls, opened, released},
    {calls: 1, opened: 1, released: 0}
  );
  tab.release();
  tab.release();
  await flush();
  assert.equal(released, 1);
  assert.equal(tab.ready(unexpected), false);
});

test("a second tab is redirected once without a seat or another request", async () => {
  let busy = 0;
  const tab = guestTab(
    "A",
    "guest",
    () => {
      busy++;
    },
    async (_key, decide) => decide(false)
  );
  assert.equal(tab.ready(unexpected), false);
  await flush();
  assert.equal(busy, 1);
  assert.equal(tab.ready(unexpected), false);
  await flush();
  assert.equal(busy, 1);
});

test("an old callback after navigation cannot enter or redirect", async () => {
  let resumed = 0;
  for (const grant of [true, false]) {
    let finish!: VoidFunction;
    const tab = guestTab(
      "A",
      "guest",
      () => {
        resumed++;
      },
      (_key, decide) =>
        new Promise<void>((resolve) => {
          finish = () => {
            void decide(grant);
            resolve();
          };
        })
    );
    tab.ready(() => {
      resumed++;
    });
    await flush();
    tab.release();
    finish();
    await flush();
    assert.equal(tab.ready(unexpected), false);
  }
  assert.equal(resumed, 0);
});

test("missing, denied and unavailable locks preserve single-tab play", async () => {
  for (const request of [
    () => undefined,
    () => {
      throw Error("storage");
    },
    () => Promise.reject(Error("denied"))
  ]) {
    const tab = guestTab("A", "guest", unexpected, request);
    let entered = 0;
    tab.ready(() => {
      entered++;
    });
    await flush();
    assert.equal(entered, 1);
    assert.equal(tab.ready(unexpected), true);
    tab.release();
  }
});
