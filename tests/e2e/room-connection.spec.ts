import {prepareSocketTest} from "./auth.utils";
import {test, expect} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";
import {inspectDatabaseMessages} from "./realtime-messages";

test("a slow creation waits for the server exactly once and then opens the room", async ({
  hostPage
}) => {
  const host = hostPage.page;
  await observeAnalytics(host);
  const writes: string[] = [];
  const queue: Array<() => void> = [];
  let hold = true;
  await prepareSocketTest(host);
  await host.routeWebSocket(
    (url) =>
      ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "9000",
    (client) => {
      const server = client.connectToServer();
      inspectDatabaseMessages(client, server, (packet, forward) => {
        const path = packet.d?.b?.p ?? "";
        if (
          packet.t === "d" &&
          packet.d?.a === "p" &&
          typeof packet.d.b?.d === "object" &&
          packet.d.b.d !== null &&
          "ownerUser" in packet.d.b.d &&
          !!packet.d.b.d.ownerUser &&
          /^\/games\/[^/]+$/.test(path)
        ) {
          writes.push(path);
          if (hold) {
            queue.push(forward);
            return;
          }
        }
        forward();
      });
    }
  );
  await host.reload();
  const create = host.getByRole("button", {name: "Create game", exact: true});
  const roomName = "slow-" + Date.now();
  await host.getByRole("textbox", {name: "Room name"}).fill(roomName);
  await create.click();
  await expect.poll(() => queue.length).toBe(1);
  await expect(
    host
      .getByRole("status")
      .filter({hasText: "Waiting for the server to confirm your room."})
  ).toBeVisible({timeout: 10000});
  expect(writes).toHaveLength(1);
  await expect(host).toHaveURL(/\/$/);
  const events = async () =>
    (await readAnalytics(host)).filter((event) => event.name === "create_room");
  expect(await events()).toHaveLength(0);
  hold = false;
  queue.forEach((release) => release());
  await expect(host).toHaveURL(/\/game\/[^/]+$/, {timeout: 15000});
  hostPage.trackCreatedRoom();
  await expect(host.getByTestId("room-invite-prompt")).toBeVisible({
    timeout: 15000
  });
  expect(host.url()).toContain("/game/" + writes[0].split("/").pop());
  expect(writes).toHaveLength(1);
  expect(await events()).toHaveLength(1);
});

test("a disconnected host can retry with the same draft without leaving a queued room", async ({
  hostPage
}) => {
  const host = hostPage.page;
  let hold = true;
  const releases: Array<() => void> = [];
  // RTDB may establish a long-poll connection before the WebSocket upgrade.
  await host.route(
    (url) =>
      ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "9000",
    async (route) => {
      if (hold) await new Promise<void>((resolve) => releases.push(resolve));
      await route.continue().catch(() => undefined);
    }
  );

  await host.routeWebSocket(
    (url) =>
      ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "9000",
    (client) => {
      const server = client.connectToServer();
      server.onMessage((frame) => {
        if (hold) releases.push(() => client.send(frame));
        else client.send(frame);
      });
    }
  );
  await host.reload();
  const draft = "retry-" + Date.now();
  const input = host.getByRole("textbox", {name: "Room name"});
  await input.fill(draft);
  const create = host.getByRole("button", {name: "Create game", exact: true});
  await create.click();
  await expect.poll(() => releases.length).toBeGreaterThan(0);
  const error = host
    .getByRole("dialog")
    .filter({hasText: /couldn't create the room/i});
  try {
    await expect(error).toBeVisible({timeout: 13000});
  } finally {
    hold = false;
    releases.forEach((release) => release());
  }
  await error.getByRole("button", {name: "OK"}).click();
  await expect(create).toBeEnabled();
  await expect(input).toHaveValue(draft);
  await expect(host.getByRole("button", {name: new RegExp(draft)})).toHaveCount(
    0
  );
  await create.click();
  await expect(host).toHaveURL(/\/game\/[^/]+$/, {timeout: 15000});
  hostPage.trackCreatedRoom();
  await expect(host.getByTestId("room-invite-prompt")).toBeVisible({
    timeout: 15000
  });
});
