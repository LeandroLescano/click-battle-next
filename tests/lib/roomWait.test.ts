import assert from "node:assert/strict";
import test from "node:test";

import {measurementParams} from "../../lib/analytics/measurement.ts";
import {
  createWaitTracker,
  waitParameters
} from "../../lib/analytics/roomWait.ts";

function fixture() {
  let at = 5;
  let marker: string | null = null;
  const store = {
    getItem: () => marker,
    setItem: (_: string, text: string) => {
      marker = text;
    }
  };
  const create = () =>
    createWaitTracker(
      () => at,
      () => store
    );
  return {
    create,
    advance: (ms: number) => {
      at += ms;
    },
    restore: (value: string) => {
      marker = value;
    }
  };
}

test("only the first host observation is timed, including a real zero", () => {
  const f = fixture(),
    t = f.create();
  t.created("A");
  assert.deepEqual(t.ready("A"), {send: true, firstRivalMs: 0});
  f.advance(240001);
  assert.deepEqual(t.ready("A"), {send: false, firstRivalMs: 0});
  t.created("B");
  f.advance(120000);
  const result = t.ready("B");
  assert.deepEqual(result, {send: true, firstRivalMs: 120000});
  f.advance(10000);
  assert.deepEqual(f.create().ready("B"), {send: false, firstRivalMs: 120000});
});

test("an interrupted wait or invalid time is excluded from the measured cohort", () => {
  const f = fixture(),
    t = f.create();
  t.created("A");
  f.advance(5000);
  const restored = f.create();
  assert.deepEqual(restored.ready("A"), {send: true, firstRivalMs: undefined});
  assert.deepEqual(waitParameters(restored.ready("A").firstRivalMs), {});
  t.created("B");
  assert.equal(t.ready("other").firstRivalMs, undefined);
  f.advance(-1);
  assert.equal(t.ready("B").firstRivalMs, undefined);
  f.restore("{");
  assert.equal(f.create().ready("C").send, true);
  f.restore(JSON.stringify({key: "C", firstRivalMs: -1}));
  assert.equal(f.create().ready("C").firstRivalMs, undefined);
});

test("blocked session storage does not break first arrivals or suppress a rematch", () => {
  let time = 20;
  const t = createWaitTracker(
    () => time,
    () => {
      throw new Error("blocked");
    }
  );
  t.created("demo");
  time = 1234.5;
  assert.deepEqual(t.ready("demo"), {send: true, firstRivalMs: 1215});
  assert.deepEqual(t.ready("demo"), {send: false, firstRivalMs: 1215});
});

test("two minutes includes exactly 120 seconds, without leaking room keys in measurement data", () => {
  const params = (time: number) =>
    measurementParams({
      ...waitParameters(time),
      roomId: "room",
      username: "example"
    });
  assert.deepEqual(params(120000), {wait_seconds: 120, within_two_minutes: 1});
  assert.deepEqual(params(120001), {
    wait_seconds: 120.001,
    within_two_minutes: 0
  });
  assert.deepEqual(
    measurementParams({wait_seconds: "room", within_two_minutes: "player"}),
    {}
  );
});
