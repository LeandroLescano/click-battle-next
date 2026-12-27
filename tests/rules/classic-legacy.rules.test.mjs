import {assertFails, assertSucceeds} from "@firebase/rules-unit-testing";
import test from "node:test";

import {
  cleanupRulesEnvironment,
  createRulesEnvironment,
  rtdb,
  ref,
  room,
  seedRoom,
  set,
  update
} from "./fixtures.mjs";

test.before(async () => createRulesEnvironment());
test.after(async () => cleanupRulesEnvironment());
test.beforeEach(async () =>
  seedRoom({
    ...room({mode: "classic-speed", roundStatus: "waiting"}),
    status: "playing"
  })
);

test("classic players retain only their own input and host remains kick authority", async () => {
  await assertSucceeds(
    set(ref(rtdb("guest"), "games/room-1/listUsers/guest/clicks"), 1)
  );
  await assertFails(
    set(ref(rtdb("guest"), "games/room-1/listUsers/host/clicks"), 1)
  );
  await assertSucceeds(
    set(ref(rtdb("host"), "games/room-1/listUsers/guest/kickOut"), true)
  );
  await assertFails(
    set(ref(rtdb("guest"), "games/room-1/listUsers/host/kickOut"), true)
  );
});

test("a Classic click must arrive while playing and only the host can clear scores on rematch", async () => {
  const member = ref(rtdb("guest"), "games/room-1/listUsers/guest/clicks");
  const target = ref(rtdb("host"), "games/room-1");
  for (const status of ["lobby", "countdown", "ended"]) {
    await seedRoom({...room({mode: "classic-speed"}), status});
    await assertFails(set(member, 1));
  }
  await seedRoom({...room({mode: "classic-speed"}), status: "playing"});
  await assertSucceeds(set(member, 1));
  await assertFails(set(member, -1));
  await assertFails(set(member, 3));
  await assertFails(set(member, 1.5));
  await assertFails(
    set(ref(rtdb("host"), "games/room-1/listUsers/guest/clicks"), 2)
  );
  await assertSucceeds(update(target, {status: "ended"}));
  await assertFails(set(member, 2));
  await assertFails(set(member, 0));
  await assertFails(
    update(target, {"listUsers/guest/clicks": 1, status: "countdown"})
  );
  await assertSucceeds(
    update(target, {"listUsers/guest/clicks": 0, status: "countdown"})
  );
  await assertSucceeds(update(target, {status: "playing"}));
  await assertSucceeds(set(member, 1));
  await assertSucceeds(update(target, {status: "ended"}));
  await assertSucceeds(
    update(target, {"listUsers/guest/clicks": 0, status: "lobby"})
  );
});
