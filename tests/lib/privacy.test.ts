import assert from "node:assert/strict";
import test from "node:test";

import {
  diagnosticFields,
  filterEvent,
  filterSamplingContext,
  privacyFilters
} from "../../observability/privacy.ts";

test("the envelope and propagated trace cannot recover private query strings", () => {
  const context = {
    trace_id: "t1",
    transaction: "/game/room-abc?invite=123#pwd=hidden"
  };
  filterSamplingContext(context);
  assert.deepEqual(context, {trace_id: "t1", transaction: "/game/[id]"});
  const seen: Record<string, (arg: unknown) => void> = {};
  const integration = privacyFilters.integrations[0];
  integration.setup({
    on: (key: string, callback: (arg: unknown) => void) => {
      seen[key] = callback;
    }
  } as unknown as Parameters<typeof integration.setup>[0]);
  context.transaction = "/click-speed-test?private=1";
  seen.createDsc(context);
  assert.equal(context.transaction, "/click-speed-test");
  context.transaction = "/legacy/game/other?pwd=abc";
  seen.beforeEnvelope([{trace: context}, []]);
  assert.equal(context.transaction, "/legacy/game/[id]");
  seen.beforeEnvelope([{}, []]);
  filterSamplingContext(null);
});

const privateUrl =
  "https://example.org/legacy/game/raw-id?invite=old&pwd=secret#pwd=secret";

test("diagnostics retain measurements and strip user, request, crumb, span and URL details", () => {
  const event = {
    request: {
      url: privateUrl,
      method: "GET",
      headers: {authorization: "secret"},
      cookies: {id: "secret"},
      data: {body: "secret"}
    },
    tags: {room_id: "raw-id", is_host: "1", game_mode: "reaction"},
    user: {id: "raw-id"},
    extra: {request: "secret"},
    contexts: {
      trace: {
        span_id: "123",
        trace_id: "456",
        op: "ui.navigation",
        data: {"url.full": privateUrl}
      },
      client: {sessionId: "secret", env: "production"}
    },
    message: "Failed " + privateUrl,
    transaction: "GET /game/raw-id#pwd=secret",
    breadcrumbs: [
      {category: "console", message: "secret"},
      {
        category: "navigation",
        data: {from: privateUrl, to: "/ranking", gameID: "raw-id"}
      }
    ],
    exception: {
      values: [
        {value: "Invalid guest@example.org at /games/raw-id/listUsers/secret"}
      ]
    },
    spans: [
      {
        description: "GET " + privateUrl,
        data: {
          "http.url": privateUrl,
          "http.query": "pwd=secret",
          duration: 123
        },
        trace_id: "456",
        span_id: "123",
        status: "ok" as const,
        start_timestamp: 0,
        timestamp: 30
      }
    ]
  };
  const safe = filterEvent(event);
  assert.doesNotMatch(
    JSON.stringify(safe),
    /raw-id|secret|guest@|invite=|pwd=/
  );
  assert.deepEqual(safe.request, {
    method: "GET",
    url: "https://example.org/legacy/game/[id]"
  });
  assert.equal(safe.contexts.trace.trace_id, "456");
  assert.equal(safe.breadcrumbs.length, 1);
  assert.equal(safe.spans[0].data.duration, 123);
  assert.equal(safe.tags.game_mode, "reaction");
  assert.equal(event.request.url, privateUrl);
});
test("metrics and automatic navigation events drop private attributes", () => {
  const attributes = {
    room_id: "r",
    roomId: "s",
    session_id: "abc",
    gameID: "abc",
    method: "GET",
    users: 2,
    game_mode: "reaction",
    with_password: true,
    object: {raw: "data"}
  };
  assert.deepEqual(privacyFilters.beforeSendMetric({attributes}).attributes, {
    method: "GET",
    users: 2,
    game_mode: "reaction"
  });
  assert.equal(
    privacyFilters.beforeBreadcrumb({category: "ui.click", message: "secret"}),
    null
  );
  assert.deepEqual(
    diagnosticFields({
      url: "https://a:secret@domain.test/how-to-play?x=1",
      "http.response.status_code": 200
    }),
    {url: "https://domain.test/how-to-play", "http.response.status_code": 200}
  );
});
