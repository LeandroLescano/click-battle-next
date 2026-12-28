import assert from "node:assert/strict";
import test from "node:test";

import {waitForAdSlot} from "../../lib/ads/slot.ts";

function tab() {
  const page = Object.assign(new EventTarget(), {
    visibilityState: "hidden" as DocumentVisibilityState
  });
  let next = 0;
  const pending = new Map<number, FrameRequestCallback>();
  const frames = {
    requestAnimationFrame(callback: FrameRequestCallback) {
      const id = next++;
      pending.set(id, callback);
      return id;
    },
    cancelAnimationFrame(id: number) {
      pending.delete(id);
    }
  };
  const show = (visible: boolean) => {
    page.visibilityState = visible ? "visible" : "hidden";
    page.dispatchEvent(new Event("visibilitychange"));
  };
  const flush = () => {
    const calls = Array.from(pending.values());
    pending.clear();
    for (const frame of calls) frame(0);
  };
  return {page, frames, show, flush, pending};
}

test("selects once at the current width when a background page becomes visible", () => {
  const {page, frames, show, flush, pending} = tab();
  let width = 1200;
  const seen: number[] = [];
  const task = waitForAdSlot(
    () => {
      seen.push(width);
      return true;
    },
    page,
    frames
  );
  width = 390;
  task.schedule();
  assert.equal(pending.size, 0);
  show(true);
  task.schedule();
  task.schedule();
  assert.equal(pending.size, 1);
  flush();
  show(false);
  show(true);
  task.schedule();
  flush();
  assert.deepEqual(seen, [390]);
  task.stop();
});

test("rechecks visibility when the frame runs and waits for sufficient space", () => {
  const {page, frames, show, flush} = tab();
  let width = 100;
  let attempts = 0;
  const task = waitForAdSlot(
    () => {
      attempts += 1;
      return width >= 250;
    },
    page,
    frames
  );
  show(true);
  page.visibilityState = "hidden"; // The event has not run yet.
  flush();
  assert.equal(attempts, 0);
  show(true);
  flush();
  assert.equal(attempts, 1);
  show(false);
  width = 320;
  task.schedule();
  flush();
  assert.equal(attempts, 1);
  show(true);
  flush();
  task.schedule();
  flush();
  assert.equal(attempts, 2);
});

test("leaving a page cancels its first frame even if the frame id is zero", () => {
  const {page, frames, show, flush, pending} = tab();
  show(true);
  const task = waitForAdSlot(
    () => assert.fail("ad after unmount"),
    page,
    frames
  );
  assert.ok(pending.has(0));
  task.stop();
  assert.equal(pending.size, 0);
  show(false);
  show(true);
  task.schedule();
  flush();
});

test("switching tabs cancels a pending frame before scheduling a new one", () => {
  const {page, frames, show, flush, pending} = tab();
  show(true);
  let attempts = 0;
  waitForAdSlot(
    () => {
      attempts += 1;
      return true;
    },
    page,
    frames
  );
  show(false);
  assert.equal(pending.size, 0);
  flush();
  assert.equal(attempts, 0);
  show(true);
  flush();
  assert.equal(attempts, 1);
});
