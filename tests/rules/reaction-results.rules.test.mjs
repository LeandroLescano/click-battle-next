import {assertFails, assertSucceeds} from "@firebase/rules-unit-testing";
import test from "node:test";

import {
  cleanupRulesEnvironment,
  createRulesEnvironment,
  falseStartResult,
  rtdb,
  ref,
  room,
  seedRoom,
  set,
  validResult
} from "./fixtures.mjs";

const resultPath = (uid) =>
  `games/room-1/reactionRounds/round-1/results/${uid}`;
test.before(async () => createRulesEnvironment());
test.after(async () => cleanupRulesEnvironment());
test.beforeEach(async () => seedRoom(room()));

test("a participant creates exactly one valid personal result", async () => {
  await assertSucceeds(
    set(ref(rtdb("guest"), resultPath("guest")), validResult())
  );
  await assertFails(
    set(ref(rtdb("guest"), resultPath("guest")), validResult())
  );
  await assertFails(
    set(ref(rtdb("guest"), resultPath("host")), validResult("host", "Host"))
  );
});

test("only the player can choose publication when submitting a valid time", async () => {
  const guest = ref(rtdb("guest"), resultPath("guest"));
  await assertFails(set(guest, {...falseStartResult(), publishWin: true}));
  for (const publishWin of ["yes", false, 1]) {
    await assertFails(set(guest, {...validResult(), publishWin}));
  }
  const result = {...validResult(), publishWin: true};
  await assertFails(set(ref(rtdb("host"), resultPath("guest")), result));
  await assertSucceeds(set(guest, result));
  await assertFails(set(guest, validResult()));
});

test("an unpublished result cannot be published after the fact", async () => {
  const guest = ref(rtdb("guest"), resultPath("guest"));
  await assertSucceeds(set(guest, validResult()));
  for (const uid of ["guest", "host"]) {
    await assertFails(
      set(ref(rtdb(uid), resultPath("guest") + "/publishWin"), true)
    );
  }
});

test("invalid identities and implausible reaction values are denied", async () => {
  await assertFails(
    set(ref(rtdb("guest"), resultPath("guest")), {
      ...validResult("host", "Guest")
    })
  );
  await assertFails(
    set(ref(rtdb("guest"), resultPath("guest")), {
      ...validResult(),
      reactionMs: 99
    })
  );
  await assertFails(
    set(ref(rtdb("guest"), resultPath("guest")), {
      ...validResult(),
      reactionMs: 5001
    })
  );
});

test("false starts carry no signal time and reaction scores use whole milliseconds", async () => {
  const guest = ref(rtdb("guest"), resultPath("guest"));
  await assertFails(set(guest, {...validResult(), reactionMs: 150.8}));
  await assertFails(set(guest, {...falseStartResult(), signalShownAt: 1000}));
  await assertSucceeds(set(guest, {...validResult(), reactionMs: 5000}));
});

test("new rounds start with an empty score sheet and a bounded response window", async () => {
  const refNew = ref(rtdb("host"), "games/room-1/reactionRounds/next");
  const round = {
    roundId: "next",
    status: "scheduled",
    signalAt: 5000,
    windowMs: 1000
  };
  await assertFails(
    set(refNew, {
      ...round,
      results: {guest: {...validResult(), publishWin: true}}
    })
  );
  await assertFails(set(refNew, {...round, winnerKey: "host"}));
  for (const windowMs of [99, 125.1, 30001])
    await assertFails(set(refNew, {...round, windowMs}));
  await assertFails(set(refNew, {...round, signalAt: 0}));
  await assertSucceeds(set(refNew, round));
  await assertFails(
    set(ref(rtdb("host"), "games/room-1/reactionRounds/next/signalAt"), 6000)
  );
  await assertFails(
    set(ref(rtdb("host"), "games/room-1/reactionRounds/next/windowMs"), 2000)
  );
});

test("two authenticated participants preserve concurrent result paths", async () => {
  const hostResult = validResult("host", "Host");
  await Promise.all([
    assertSucceeds(set(ref(rtdb("guest"), resultPath("guest")), validResult())),
    assertSucceeds(set(ref(rtdb("host"), resultPath("host")), hostResult))
  ]);
});

test("a false start remains valid if RTDB reaches signal before the local signal is visible", async () => {
  await seedRoom(room({roundStatus: "scheduled"}));
  await assertSucceeds(
    set(ref(rtdb("guest"), resultPath("guest")), falseStartResult())
  );

  await seedRoom(room({roundStatus: "signal"}));
  await assertSucceeds(
    set(ref(rtdb("guest"), resultPath("guest")), falseStartResult())
  );
});

test("a removed player cannot add a Reaction input after the host confirms the removal", async () => {
  await assertSucceeds(
    set(ref(rtdb("host"), "games/room-1/listUsers/guest/kickOut"), true)
  );
  await assertFails(
    set(ref(rtdb("guest"), resultPath("guest")), validResult())
  );
  await assertSucceeds(
    set(ref(rtdb("host"), resultPath("host")), validResult("host", "Host"))
  );
});
