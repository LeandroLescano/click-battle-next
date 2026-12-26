import assert from "node:assert/strict";
import test from "node:test";

import {
  escapeEmailText,
  handleFeedback,
  MAX_MESSAGE_LENGTH
} from "../../lib/feedback.ts";

const request = (body: unknown, token = "test") =>
  new Request("http://localhost/api/sendEmail", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: token ? {authorization: "Bearer " + token} : {}
  });

test("rejects malformed, empty, non-string and oversized messages before contacting a provider", async () => {
  let calls = 0;
  for (const body of [
    "{",
    null,
    {},
    [],
    {message: 1},
    {message: ["a"]},
    {message: ""},
    {message: "  \n "},
    {message: "x".repeat(MAX_MESSAGE_LENGTH + 1)}
  ]) {
    const result = await handleFeedback(request(body), {
      verify: async () => {
        calls++;
        return {};
      },
      deliver: async () => {
        calls++;
      }
    });
    assert.equal(result.status, 400);
  }
  assert.equal(calls, 0);
});

test("requires an authenticated sender with an account email", async () => {
  let delivered = 0;
  for (const [token, status] of [
    ["", 401],
    ["bad", 401],
    ["guest", 403],
    ["invalid", 403]
  ] as const) {
    const result = await handleFeedback(
      request({author: "test@example.org", message: "hello"}, token),
      {
        verify: async (value) => {
          if (value === "bad") throw new Error("test");
          if (value === "guest") return {};
          return {email: "one@example.org\nsecond@example.org"};
        },
        deliver: async () => {
          delivered++;
        }
      }
    );
    assert.equal(result.status, status);
  }
  assert.equal(delivered, 0);
});

test("accepts only the sender from the verified identity and keeps a multiline message", async () => {
  const sent: unknown[] = [];
  const result = await handleFeedback(
    request({author: "other@example.org", message: "  Hola\nOtra línea "}),
    {
      verify: async () => ({email: "person@example.org"}),
      deliver: async (payload) => {
        sent.push(payload);
      }
    }
  );
  assert.equal(result.status, 200);
  assert.deepEqual(sent, [
    {author: "person@example.org", message: "Hola\nOtra línea"}
  ]);
  assert.equal(
    escapeEmailText("A & B <b>'hola'</b>"),
    "A &amp; B &lt;b&gt;&#39;hola&#39;&lt;/b&gt;"
  );
});

test("transport failure returns a generic response without delivery details", async () => {
  const result = await handleFeedback(request({message: "hello"}), {
    verify: async () => ({email: "person@example.org"}),
    deliver: async () => {
      throw new Error("internal details");
    }
  });
  assert.equal(result.status, 500);
  assert.deepEqual(await result.json(), {status: "failure"});
});
