import assert from "node:assert/strict";
import test from "node:test";

import {
  boundedRankingRead,
  availableRankings
} from "../../lib/ranking/recovery.ts";

test("cold requests share a read, not a permanent result", async () => {
  let reads = 0;
  const read = boundedRankingRead(async () => ++reads);
  const pending = read();
  assert.equal(read(), pending);
  assert.equal(await pending, 1);
  assert.equal(await read(), 2);
});

test("a failed public read can be retried, including synchronous SDK failures", async () => {
  let attempts = 0;
  const read = boundedRankingRead(() => {
    if (++attempts === 1) throw new Error("unavailable");
    return attempts === 2
      ? Promise.reject(new Error("retry later"))
      : Promise.resolve([]);
  });
  await assert.rejects(read(), /unavailable/);
  await assert.rejects(read(), /retry later/);
  assert.deepEqual(await read(), []);
});

test("a timed out lookup cannot displace a newer in-flight read", async (t) => {
  t.mock.timers.enable({apis: ["setTimeout"]});
  const resolve: Array<(value: number) => void> = [];
  const read = boundedRankingRead(
    () => new Promise<number>((done) => resolve.push(done)),
    4000
  );
  const first = read();
  await Promise.resolve();
  t.mock.timers.tick(3999);
  assert.equal(first, read());
  t.mock.timers.tick(1);
  await assert.rejects(first, /Ranking read timed out/);
  const next = read();
  await Promise.resolve();
  assert.equal(resolve.length, 2);
  resolve[0](1);
  await Promise.resolve();
  assert.equal(read(), next);
  resolve[1](2);
  assert.equal(await next, 2);
});

test("empty standings are valid, a failed mode is unavailable and contains no diagnostics", async () => {
  const classic = {users: [], lastUpdate: new Date(0)};
  const reaction = {entries: [], lastUpdate: new Date(123)};
  const fail = () => Promise.reject(new Error("private details"));
  assert.deepEqual(await availableRankings(Promise.resolve(classic), fail()), {
    "classic-speed": {entries: [], lastUpdate: classic.lastUpdate},
    reaction: null
  });
  assert.deepEqual(await availableRankings(fail(), Promise.resolve(reaction)), {
    "classic-speed": null,
    reaction
  });
  assert.deepEqual(await availableRankings(fail(), fail()), {
    "classic-speed": null,
    reaction: null
  });
  assert.deepEqual(
    await availableRankings(
      Promise.resolve(classic),
      Promise.resolve(reaction)
    ),
    {
      "classic-speed": {entries: [], lastUpdate: classic.lastUpdate},
      reaction
    }
  );
});
