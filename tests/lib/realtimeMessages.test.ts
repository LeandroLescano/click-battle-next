import assert from "node:assert/strict";
import test from "node:test";

import {inspectDatabaseMessages} from "../e2e/realtime-messages.ts";

function socket(hold?: number) {
  const sent: (Buffer | string)[] = [];
  const seen: unknown[] = [];
  let receive!: (frame: string | Buffer) => void;
  let release: (() => void) | undefined;
  inspectDatabaseMessages(
    {
      onMessage(handle) {
        receive = handle;
      }
    },
    {
      send(frame) {
        sent.push(frame);
      }
    },
    (packet, forward) => {
      seen.push(packet);
      if (hold !== undefined && packet.d?.r === hold) release = forward;
      else forward();
    }
  );
  return {
    sent,
    seen,
    receive,
    release() {
      assert.ok(release);
      release();
    }
  };
}

const message = {t: "d", d: {r: 41, b: {p: "/games", d: "x".repeat(21500)}}};
const json = JSON.stringify(message);
const frame = json.slice(0, 16384);
const rest = json.slice(16384);
const ack = {t: "d", d: {r: 42, b: {s: "ok"}}};

test("the 16 KiB first part of a room list is not a complete message", () => {
  assert.throws(() => JSON.parse(frame), SyntaxError);
  const db = socket();
  db.receive("2");
  db.receive(frame);
  assert.deepEqual(db.sent, []);
  assert.deepEqual(db.seen, []);
  db.receive(rest);
  assert.deepEqual(db.seen, [message]);
  assert.deepEqual(db.sent, ["2", frame, rest]);
});

test("a held message keeps its own header when a different request completes", () => {
  const db = socket(41);
  const other = JSON.stringify(ack);
  ["2", frame, rest, other].forEach(db.receive);
  assert.deepEqual(db.seen, [message, ack]);
  assert.deepEqual(db.sent, [other]);
  db.release();
  assert.deepEqual(db.sent, [other, "2", frame, rest]);
});

test("numeric and object parts are payload while the opposite direction stays independent", () => {
  const request = socket();
  const response = socket();
  const parts = ["4", '{"t":"d","d":{"r":', "0", ',"b":', '{"s":"ok"}}}'];
  parts.slice(0, 3).forEach(request.receive);
  response.receive(JSON.stringify(ack));
  assert.deepEqual(response.seen, [ack]);
  parts.slice(3).forEach(request.receive);
  assert.deepEqual(request.sent, parts);
  assert.deepEqual(request.seen, [{t: "d", d: {r: 0, b: {s: "ok"}}}]);
});

test("keepalives and binary data pass through unchanged", () => {
  const db = socket();
  const messages = ["0", Buffer.from([0, 42]), "0"];
  messages.forEach(db.receive);
  assert.deepEqual(db.seen, []);
  assert.deepEqual(db.sent, messages);
});

test("invalid complete JSON still fails a test", () => {
  const db = socket();
  assert.throws(() => db.receive("{"), SyntaxError);
  db.receive("2");
  db.receive('{"t":');
  assert.throws(() => db.receive("}"), SyntaxError);
});
