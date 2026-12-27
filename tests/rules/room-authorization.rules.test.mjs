import {assertFails, assertSucceeds} from "@firebase/rules-unit-testing";
import test from "node:test";

import {
  cleanupRulesEnvironment,
  createRulesEnvironment,
  rtdb,
  ref,
  remove,
  room,
  seedRoom,
  set,
  update
} from "./fixtures.mjs";

test.before(async () => createRulesEnvironment());
test.after(async () => cleanupRulesEnvironment());
test.beforeEach(async () => seedRoom(room()));

test("only the host can switch between supported modes in an idle lobby", async () => {
  const switchableRoom = room({mode: "classic-speed"});
  delete switchableRoom.reactionCurrentRoundId;
  delete switchableRoom.reactionRounds;
  switchableRoom.modeSettings = {gameMode: "classic-speed", config: {}};
  await seedRoom(switchableRoom);

  const reactionSettings = {gameMode: "reaction", config: {windowMs: 1500}};
  await assertFails(
    update(ref(rtdb("guest"), "games/room-1"), {
      gameMode: "reaction",
      modeSettings: reactionSettings
    })
  );
  await assertSucceeds(
    update(ref(rtdb("host"), "games/room-1"), {
      gameMode: "reaction",
      modeSettings: reactionSettings
    })
  );
  await assertFails(
    update(ref(rtdb("host"), "games/room-1"), {
      gameMode: "precision",
      modeSettings: {gameMode: "precision", config: {targetCount: 10}}
    })
  );
  await assertFails(
    set(ref(rtdb("host"), "games/room-1/gameMode"), "classic-speed")
  );
  await assertFails(
    set(ref(rtdb("host"), "games/room-1/modeSettings"), {
      gameMode: "classic-speed",
      config: {}
    })
  );
  await assertFails(
    update(ref(rtdb("host"), "games/room-1"), {
      gameMode: "classic-speed",
      modeSettings: {gameMode: "classic-speed", config: {}},
      status: "playing"
    })
  );
});

test("mode switches are blocked once a reaction round is active", async () => {
  await assertFails(
    update(ref(rtdb("host"), "games/room-1"), {
      gameMode: "classic-speed",
      modeSettings: {gameMode: "classic-speed", config: {}}
    })
  );
});

test("existing rooms cannot be replaced and owner identity is immutable", async () => {
  await assertFails(set(ref(rtdb("guest"), "games/room-1"), room()));
  await assertFails(
    update(ref(rtdb("host"), "games/room-1/ownerUser"), {key: "guest"})
  );
});

test("a player may remove an absent membership for disconnect cleanup", async () => {
  await assertSucceeds(
    remove(ref(rtdb("new-guest"), "games/room-1/listUsers/new-guest"))
  );
});

test("only the owner renews the host lease and writes its disconnect signal", async () => {
  await assertSucceeds(
    update(ref(rtdb("host"), "games/room-1/hostLease"), {
      ownerId: "host",
      sessionId: "session-1",
      claimedAt: 1,
      lastRenewedAt: 2
    })
  );
  await assertFails(
    update(ref(rtdb("guest"), "games/room-1/hostLease"), {ownerId: "guest"})
  );
  await assertSucceeds(
    set(ref(rtdb("host"), "roomHostDisconnects/room-1/session-1"), {
      disconnectedAt: 3
    })
  );
  await assertFails(
    set(ref(rtdb("guest"), "roomHostDisconnects/room-1/session-1"), {
      disconnectedAt: 3
    })
  );
});

test("authenticated viewers convert only expired rooms to cleanup tombstones", async () => {
  const tombstone = {
    cleanupTombstone: {
      closedAt: 90_001,
      version: 1
    }
  };

  await assertSucceeds(
    update(ref(rtdb("host"), "games/room-1/hostLease"), {
      ownerId: "host",
      sessionId: "session-1",
      claimedAt: Date.now(),
      lastRenewedAt: Date.now()
    })
  );
  await assertFails(set(ref(rtdb("guest"), "games/room-1"), tombstone));

  await assertSucceeds(
    update(ref(rtdb("host"), "games/room-1/hostLease"), {
      ownerId: "host",
      sessionId: "session-1",
      claimedAt: 1,
      lastRenewedAt: 1
    })
  );
  await assertSucceeds(
    set(ref(rtdb("host"), "roomHostDisconnects/room-1/session-1"), {
      disconnectedAt: 2
    })
  );
  await assertSucceeds(set(ref(rtdb("guest"), "games/room-1"), tombstone));
  await assertSucceeds(remove(ref(rtdb("guest"), "games/room-1")));
  await assertSucceeds(
    remove(ref(rtdb("guest"), "roomHostDisconnects/room-1"))
  );
});

test("cleanup tombstones cannot retain or alter room fields", async () => {
  const tombstone = {
    cleanupTombstone: {
      closedAt: 90_001,
      version: 1
    },
    ...room()
  };

  await assertSucceeds(
    update(ref(rtdb("host"), "games/room-1/hostLease"), {
      ownerId: "host",
      sessionId: "session-1",
      claimedAt: 1,
      lastRenewedAt: 1
    })
  );
  await assertFails(set(ref(rtdb("guest"), "games/room-1"), tombstone));
});

test("a confirmed disconnect closes before lease expiry only after its grace", async () => {
  const recentRenewal = Date.now() - 6_000;
  const recentDisconnect = recentRenewal + 1_000;
  const recentTombstone = {
    cleanupTombstone: {
      closedAt: recentDisconnect + 30_000,
      version: 1
    }
  };

  await assertSucceeds(
    update(ref(rtdb("host"), "games/room-1/hostLease"), {
      ownerId: "host",
      sessionId: "session-1",
      claimedAt: recentRenewal,
      lastRenewedAt: recentRenewal
    })
  );
  await assertSucceeds(
    set(ref(rtdb("host"), "roomHostDisconnects/room-1/session-1"), {
      disconnectedAt: recentDisconnect
    })
  );
  await assertFails(set(ref(rtdb("guest"), "games/room-1"), recentTombstone));

  const lastRenewedAt = Date.now() - 32_000;
  const disconnectedAt = lastRenewedAt + 1_000;
  const tombstone = {
    cleanupTombstone: {
      closedAt: disconnectedAt + 30_000,
      version: 1
    }
  };

  await assertSucceeds(
    update(ref(rtdb("host"), "games/room-1/hostLease"), {
      ownerId: "host",
      sessionId: "session-1",
      claimedAt: lastRenewedAt,
      lastRenewedAt
    })
  );
  await assertSucceeds(
    set(ref(rtdb("host"), "roomHostDisconnects/room-1/session-1"), {
      disconnectedAt
    })
  );
  await assertSucceeds(set(ref(rtdb("guest"), "games/room-1"), tombstone));
});

test("users may write only their own RTDB profile", async () => {
  await assertSucceeds(
    set(ref(rtdb("guest"), "users/guest"), {nickname: "Guest"})
  );
  await assertFails(set(ref(rtdb("guest"), "users/host"), {nickname: "Host"}));
});

const newcomer = {username: "Host", rol: "visitor", clicks: 0};

test("a late join or owner metadata cannot reopen a deleted room", async () => {
  await assertSucceeds(remove(ref(rtdb("host"), "games/room-1")));
  await assertFails(
    set(ref(rtdb("late"), "games/room-1/listUsers/late"), newcomer)
  );
  await assertFails(
    set(ref(rtdb("host"), "games/room-1/ownerUser"), {
      key: "host",
      username: "Host"
    })
  );
  await assertSucceeds(
    remove(ref(rtdb("late"), "games/room-1/listUsers/late"))
  );
});

test("an atomic host and a same-name guest use distinct identities", async () => {
  await seedRoom(null);
  const base = room();
  delete base.reactionCurrentRoundId;
  delete base.reactionRounds;
  const initial = {
    ...base,
    gameMode: "classic-speed",
    modeSettings: {gameMode: "classic-speed", config: {}},
    listUsers: {host: base.listUsers.host}
  };
  await assertSucceeds(set(ref(rtdb("host"), "games/room-1"), initial));
  const member = ref(rtdb("second"), "games/room-1/listUsers/second");
  await assertFails(set(member, {...newcomer, rol: "owner"}));
  await assertFails(set(member, {...newcomer, key: "host"}));
  await assertSucceeds(set(member, {...newcomer, key: "second"}));
  await assertFails(update(member, {clicks: 1}));
  await assertSucceeds(
    set(ref(rtdb("host"), "games/room-1/status"), "playing")
  );
  await assertSucceeds(update(member, {clicks: 1}));
  await assertFails(update(member, {rol: "owner"}));
  await assertSucceeds(remove(member));
  await assertSucceeds(set(member, newcomer));
});

test("a room marked for cleanup cannot acquire a new participant", async () => {
  await seedRoom({cleanupTombstone: {closedAt: 1, version: 1}});
  await assertFails(
    set(ref(rtdb("late"), "games/room-1/listUsers/late"), newcomer)
  );
});

test("a room without a mode keeps legacy classic inputs and rejects input from removed guests", async () => {
  const old = room();
  delete old.gameMode;
  old.status = "playing";
  await seedRoom(old);
  const clicks = ref(rtdb("guest"), "games/room-1/listUsers/guest/clicks");
  await assertSucceeds(set(clicks, 1));
  await assertSucceeds(
    set(ref(rtdb("host"), "games/room-1/listUsers/guest/kickOut"), true)
  );
  await assertFails(set(clicks, 2));
  await assertSucceeds(
    remove(ref(rtdb("guest"), "games/room-1/listUsers/guest"))
  );
});

test("Classic settings cannot change during countdown or play, even in a multi-path write", async () => {
  const game = room({mode: "classic-speed"});
  delete game.reactionCurrentRoundId;
  delete game.reactionRounds;
  game.modeSettings = {gameMode: "classic-speed", config: {}};
  const host = ref(rtdb("host"), "games/room-1");
  const guest = ref(rtdb("guest"), "games/room-1");
  for (const status of ["lobby", "ended"]) {
    await seedRoom({...game, status});
    await assertFails(update(guest, {"settings/timer": 10}));
    await assertSucceeds(update(host, {"settings/timer": 10, roomName: "New"}));
    await assertFails(
      update(host, {status: "countdown", "settings/timer": 15})
    );
  }
  for (const status of ["countdown", "playing"]) {
    await seedRoom({...game, status});
    await assertFails(update(host, {"settings/timer": 60}));
    await assertFails(update(host, {"settings/password": null}));
    await assertFails(update(host, {roomName: "Live"}));
    await assertFails(update(host, {status: "ended", "settings/timer": 10}));
    await assertSucceeds(update(host, {status: "ended"}));
  }
});
test("Reaction settings stay locked until the selected signal ends", async () => {
  const host = ref(rtdb("host"), "games/room-1");
  for (const roundStatus of ["scheduled", "signal"]) {
    await seedRoom(room({roundStatus}));
    await assertFails(update(host, {"settings/maxUsers": 2}));
    await assertFails(update(host, {roomName: "Changed"}));
  }
  await seedRoom(room({roundStatus: "ended"}));
  await assertSucceeds(
    update(host, {
      "settings/password": null,
      "settings/timer": 15,
      roomName: "Done"
    })
  );
});
