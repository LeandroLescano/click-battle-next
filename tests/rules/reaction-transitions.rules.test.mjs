import {assertFails, assertSucceeds} from "@firebase/rules-unit-testing";
import test from "node:test";

import {
  cleanupRulesEnvironment,
  createRulesEnvironment,
  remove,
  rtdb,
  ref,
  room,
  seedRoom,
  set
} from "./fixtures.mjs";

test.before(async () => createRulesEnvironment());
test.after(async () => cleanupRulesEnvironment());
test.beforeEach(async () => seedRoom(room({roundStatus: "scheduled"})));

test("reaction round writes are unavailable in a Classic Speed room", async () => {
  await seedRoom(room({mode: "classic-speed", roundStatus: "scheduled"}));

  await assertFails(
    set(ref(rtdb("host"), "games/room-1/reactionRounds/round-2"), {
      roundId: "round-2",
      status: "scheduled",
      signalAt: 1000,
      windowMs: 5000
    })
  );
});

test("only host can create and transition a secure round", async () => {
  await assertFails(
    set(ref(rtdb("guest"), "games/room-1/reactionRounds/round-2"), {
      roundId: "round-2",
      status: "scheduled",
      signalAt: 1000,
      windowMs: 5000
    })
  );
  await assertSucceeds(
    set(ref(rtdb("host"), "games/room-1/reactionRounds/round-2"), {
      roundId: "round-2",
      status: "scheduled",
      signalAt: 1000,
      windowMs: 5000
    })
  );
  await assertFails(
    set(
      ref(rtdb("guest"), "games/room-1/reactionRounds/round-1/status"),
      "signal"
    )
  );
  await assertSucceeds(
    set(
      ref(rtdb("host"), "games/room-1/reactionRounds/round-1/status"),
      "signal"
    )
  );
  await assertSucceeds(
    set(
      ref(rtdb("host"), "games/room-1/reactionRounds/round-1/status"),
      "ended"
    )
  );
});

test("the host can remove an unactivated round after activation fails", async () => {
  await assertSucceeds(
    set(ref(rtdb("host"), "games/room-1/reactionRounds/orphan"), {
      roundId: "orphan",
      status: "scheduled",
      signalAt: 1000,
      windowMs: 5000
    })
  );
  await assertSucceeds(
    remove(ref(rtdb("host"), "games/room-1/reactionRounds/orphan"))
  );
  await assertFails(
    remove(ref(rtdb("host"), "games/room-1/reactionRounds/round-1"))
  );
});
