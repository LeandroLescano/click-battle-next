import {prepareSocketTest} from "./auth.utils";
import {expect, test} from "./fixtures";
import {inspectDatabaseMessages} from "./realtime-messages";

test("a large lobby waits for the current host signal and follows a replacement session", async ({
  hostPage,
  userPage
}) => {
  const guest = userPage.page;
  // Do not let another live lobby adjudicate this test's expired lease
  // before its disconnect (still within grace) has been installed.
  await guest.goto("about:blank");
  const name = "lease-" + Date.now().toString(36);
  const id = await hostPage.createRoom({roomName: name});
  const lease = await hostPage.getHostLease(id);
  if (!lease) throw Error("Host must have a session");
  await hostPage.closeAndWaitForDisconnect(id, lease.sessionId);
  const current = await hostPage.getRoom(id);
  if (!current) throw Error("Room closed too early");
  const now = Date.now();
  await hostPage.setRawRoomAsAdmin(id, {
    ...current,
    // A single games snapshot can span multiple RTDB frames.
    fixturePadding: "x".repeat(18000),
    hostLease: {...lease, claimedAt: now - 100_000, lastRenewedAt: now - 95_000}
  });
  await hostPage.setDisconnectSignal(id, lease.sessionId, now - 500);
  await hostPage.setDisconnectSignal(id, "unrelated", now - 60_000);

  const listens: string[] = [];
  const removals: string[] = [];
  const holds: Array<() => void> = [];
  let delay = true;
  let large = false;
  const first = "/roomHostDisconnects/" + id + "/" + lease.sessionId;
  const second = "/roomHostDisconnects/" + id + "/replacement";
  await prepareSocketTest(guest);
  await guest.routeWebSocket(
    (url) =>
      ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "9000",
    (client) => {
      const server = client.connectToServer();
      inspectDatabaseMessages(client, server, ({d}, forward) => {
        const path = (d?.b?.p ?? "").replace(/\/$/, "");
        if (path.startsWith("/roomHostDisconnects")) {
          if (d?.a === "q") listens.push(path);
          if (d?.a === "n") removals.push(path);
        }
        if (delay && path === first && d?.a === "q") {
          holds.push(forward);
          return;
        }
        forward();
      });
      inspectDatabaseMessages(server, client, ({d}, forward) => {
        if (
          /^\/?games\/?$/.test(d?.b?.p ?? "") &&
          JSON.stringify(d?.b?.d ?? null).length > 16_384
        )
          large = true;
        forward();
      });
    }
  );
  await guest.goto("/");
  await expect.poll(() => holds.length).toBeGreaterThan(0);
  expect(large).toBe(true);
  expect(listens).not.toContain("/roomHostDisconnects");
  expect(listens).not.toContain("/roomHostDisconnects/" + id);
  expect(listens).not.toContain("/roomHostDisconnects/" + id + "/unrelated");
  expect((await hostPage.getRoom(id))?.hostLease).toMatchObject({
    sessionId: lease.sessionId
  });
  delay = false;
  holds.splice(0).forEach((send) => send());
  const card = guest.getByRole("button", {name: new RegExp(name)});
  await expect(card).toBeVisible();
  const fresh = Date.now();
  await hostPage.setHostLease(id, {
    ...lease,
    sessionId: "replacement",
    claimedAt: fresh,
    lastRenewedAt: fresh
  });
  await expect.poll(() => listens).toContain(second);
  await expect.poll(() => removals).toContain(first);
  const count = listens.length;
  await hostPage.renewHostLease(id);
  await hostPage.setDisconnectSignal(id, lease.sessionId, now - 60_000);
  // An acknowledged rename acts as the barrier for the previous writes.
  const renamed = "later-" + name;
  const updated = await hostPage.getRoom(id);
  if (!updated) throw Error("A prior session retired the active host");
  await hostPage.setRawRoomAsAdmin(id, {...updated, roomName: renamed});
  await expect(
    guest.getByRole("button", {name: new RegExp(renamed)})
  ).toBeVisible();
  expect(listens).toHaveLength(count);
  await hostPage.removeRoom(id);
  await expect.poll(() => removals).toContain(second);
});
