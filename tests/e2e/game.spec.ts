import {expect, test, type Page} from "./fixtures";
import {observeAnalytics, readAnalytics} from "./observe-analytics";
import {startAndClickRapidly} from "./rapid-clicks";

const uniqueRoomName = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const getCurrentReactionRound = (
  room: {
    reactionCurrentRoundId?: string | null;
    reactionRounds?: Record<string, unknown>;
  } | null
) => {
  const roundId = room?.reactionCurrentRoundId;

  return roundId ? room?.reactionRounds?.[roundId] : undefined;
};

const getButtonBox = async (page: Page, name: string) => {
  const button = page.getByRole("button", {name});
  const box = await button.boundingBox();

  expect(box).not.toBeNull();

  return box!;
};

const expectStableBox = (
  before: {x: number; y: number; width: number; height: number},
  after: {x: number; y: number; width: number; height: number}
) => {
  expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
};

const finishReactionRoundWithHostWinner = async (
  hostPage: Page,
  userPage: Page
) => {
  await expect(hostPage.getByRole("button", {name: "Click!"})).toBeVisible({
    timeout: 7000
  });
  await expect(userPage.getByRole("button", {name: "Click!"})).toBeVisible({
    timeout: 7000
  });

  await hostPage.waitForTimeout(120);
  await hostPage.getByRole("button", {name: "Click!"}).click();
  await userPage.waitForTimeout(120);
  await userPage.getByRole("button", {name: "Click!"}).click();

  await expect(hostPage.getByText(/Winner: guesthost1/i)).toBeVisible({
    timeout: 7000
  });
};

test.describe("Game", () => {
  // Keep room fixtures sequential but allow later independent cases after a failure.
  test.describe.configure({mode: "default"});

  test("Should create classic-speed and reaction rooms with visible mode labels", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const classicRoomName = uniqueRoomName("classic-mode-room");
    const reactionRoomName = uniqueRoomName("reaction-mode-room");

    await hostPage.createRoom({roomName: classicRoomName});
    await userPage.goto("/");
    const classicRoomCard = userPage.getByRole("button", {
      name: new RegExp(classicRoomName, "i")
    });
    await expect(classicRoomCard).toBeVisible();
    await expect(classicRoomCard.getByText("Classic Speed")).toBeVisible();

    await hostPage.page.goto("/");
    const speedBattle = hostPage.page.getByRole("radio", {
      name: "Speed Battle"
    });
    const reactionBattle = hostPage.page.getByRole("radio", {
      name: "Reaction Battle"
    });

    await expect(speedBattle).toBeChecked();
    await reactionBattle.check();
    await expect(reactionBattle).toBeChecked();
    await speedBattle.check();
    await expect(speedBattle).toBeChecked();

    await hostPage.createRoom({
      gameMode: "reaction",
      roomName: reactionRoomName
    });
    await userPage.goto("/");
    const reactionRoomCard = userPage.getByRole("button", {
      name: new RegExp(reactionRoomName, "i")
    });
    await expect(reactionRoomCard).toBeVisible();
    await expect(reactionRoomCard.getByText("Reaction Battle")).toBeVisible();
  });

  test("Should play a game between two users", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomName = uniqueRoomName("classic-round");
    const roomID = await hostPage.createRoom({roomName});
    await expect(hostPage.page.getByText("Press start to play")).toBeVisible();
    await expect(
      hostPage.page.getByRole("button", {name: "Start!"})
    ).toBeDisabled();
    await expect(
      hostPage.page.getByRole("button", {name: "Settings", exact: true})
    ).toBeVisible();

    await userPage
      .getByRole("button", {name: new RegExp(roomName, "i")})
      .click();
    await userPage.waitForURL(/\/game\//);

    expect(userPage.url().split("/").pop()).toEqual(roomID);
    await expect(
      userPage.getByRole("button", {name: "Settings", exact: true})
    ).not.toBeVisible();

    await expect(hostPage.page.getByText("guestuser1")).toBeVisible();
    await hostPage.page.getByText("Start!").click();

    await Promise.all(
      [userPage, hostPage.page].map((page) =>
        expect(
          page.getByRole("button", {name: "Click", exact: true})
        ).toBeEnabled({timeout: 10000})
      )
    );

    await Promise.all([
      hostPage.page
        .getByRole("button", {name: "Click"})
        .click({clickCount: 20, delay: 100}),
      userPage
        .getByRole("button", {name: "Click"})
        .click({clickCount: 10, delay: 200})
    ]);

    await expect(hostPage.page.locator("#result")).toBeVisible({
      timeout: 10000
    });
    await expect(
      userPage.getByRole("heading", {name: "2nd place"})
    ).toBeVisible({
      timeout: 10000
    });
    await expect(hostPage.page.getByText(/remaining/i)).not.toBeVisible();
    const roomBeforeRematch = await hostPage.getRoom(roomID);
    expect(roomBeforeRematch).not.toBeNull();
    const preservedRoomState = {
      gameMode: roomBeforeRematch?.gameMode,
      players: Object.keys(roomBeforeRematch?.listUsers ?? {}).sort(),
      roomName: roomBeforeRematch?.roomName,
      settings: roomBeforeRematch?.settings
    };
    const backToLobbyButton = hostPage.page.getByRole("button", {
      name: "Back to lobby"
    });
    await expect(backToLobbyButton).toBeVisible();
    const rematchButton = hostPage.page.getByRole("button", {
      name: "Rematch"
    });
    await expect(rematchButton).toBeVisible();
    await expect(
      userPage.getByRole("button", {name: "Rematch"})
    ).not.toBeVisible();
    await rematchButton.click();

    await expect(
      hostPage.page.getByRole("button", {name: "Click"})
    ).toBeDisabled();
    await expect
      .poll(
        async () => {
          const room = await hostPage.getRoom(roomID);
          return {
            ...preservedRoomState,
            clicks: Object.values(room?.listUsers ?? {}).map(
              ({clicks}) => clicks
            ),
            gameMode: room?.gameMode,
            hasStartTime: typeof room?.startTime === "number",
            players: Object.keys(room?.listUsers ?? {}).sort(),
            roomName: room?.roomName,
            settings: room?.settings,
            status: room?.status
          };
        },
        {timeout: 7000}
      )
      .toEqual({
        ...preservedRoomState,
        clicks: [0, 0],
        hasStartTime: true,
        status: "countdown"
      });
  });

  test("Should return a Classic Speed result to the lobby without starting", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomName = uniqueRoomName("classic-back-to-lobby");
    const roomID = await hostPage.createRoom({roomName});

    await userPage
      .getByRole("button", {name: new RegExp(roomName, "i")})
      .click();
    await userPage.waitForURL(/\/game\//);
    await hostPage.page.getByRole("button", {name: "Start!"}).click();

    await Promise.all(
      [userPage, hostPage.page].map((page) =>
        expect(
          page.getByRole("button", {name: "Click", exact: true})
        ).toBeEnabled({timeout: 10000})
      )
    );
    await Promise.all([
      hostPage.page
        .getByRole("button", {name: "Click"})
        .click({clickCount: 20, delay: 100}),
      userPage
        .getByRole("button", {name: "Click"})
        .click({clickCount: 10, delay: 200})
    ]);

    await expect(hostPage.page.locator("#result")).toBeVisible({
      timeout: 10000
    });
    await hostPage.page.getByRole("button", {name: "Back to lobby"}).click();

    await expect(
      hostPage.page.getByRole("button", {name: "Start!"})
    ).toBeEnabled();
    await expect
      .poll(
        async () => {
          const room = await hostPage.getRoom(roomID);
          return {
            clicks: Object.values(room?.listUsers ?? {}).map(
              ({clicks}) => clicks
            ),
            hasStartTime: typeof room?.startTime === "number",
            status: room?.status
          };
        },
        {timeout: 7000}
      )
      .toEqual({clicks: [0, 0], hasStartTime: false, status: "lobby"});
  });

  test("Should play a reaction round with false start and valid winner", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomName = uniqueRoomName("reaction-false-start");
    const roomID = await hostPage.createRoom({gameMode: "reaction", roomName});

    await expect(
      hostPage.page.getByRole("button", {name: "Start reaction round"})
    ).toBeVisible();

    await userPage
      .getByRole("button", {name: new RegExp(roomName, "i")})
      .click();
    await userPage.waitForURL(/\/game\//);
    expect(userPage.url().split("/").pop()).toEqual(roomID);

    const publish = userPage.getByRole("checkbox", {
      name: /winning times in the public ranking/
    });
    await expect(publish).not.toBeChecked();
    await publish.check();
    await expect(
      hostPage.page.getByRole("checkbox", {
        name: /winning times in the public ranking/
      })
    ).not.toBeChecked();

    await hostPage.page
      .getByRole("button", {name: "Start reaction round"})
      .click();
    await hostPage.page.getByRole("button", {name: "Stay ready..."}).click();

    await expect(
      hostPage.page.getByRole("heading", {name: "False start"})
    ).toBeVisible();
    await expect(userPage.getByRole("button", {name: "Click!"})).toBeVisible({
      timeout: 7000
    });

    await userPage.waitForTimeout(120);
    await userPage.getByRole("button", {name: "Click!"}).click();

    await expect(userPage.getByText(/Winner: guestuser1/i)).toBeVisible({
      timeout: 7000
    });
    await expect(userPage.getByText(/Your reaction was .* ms/i)).toBeVisible();
    // Closing the host tab after a completed round must not lose that round
    // or manufacture a normal host exit.
    await hostPage.expectRoomHistory(roomID, {
      roundsPlayed: 1,
      hadAnyGame: true,
      gamesPlayed: [
        {
          gameMode: "reaction",
          winnerUsername: "guestuser1",
          falseStarts: 1,
          eligible: true,
          validReactions: 1,
          noReactions: 0,
          numberOfUsers: 2
        }
      ]
    });
    await hostPage.page.close();
    const history = await hostPage.getRoomHistory(roomID);
    expect(history?.closedReason).not.toBe("host-left");
    expect(history?.removed).toBeUndefined();
  });

  test("Should keep reaction action stable and return to lobby after result", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomName = uniqueRoomName("reaction-lobby-reset");
    const roomID = await hostPage.createRoom({
      gameMode: "reaction",
      roomName
    });

    await userPage
      .getByRole("button", {name: new RegExp(roomName, "i")})
      .click();
    await userPage.waitForURL(/\/game\//);
    expect(userPage.url().split("/").pop()).toEqual(roomID);

    await hostPage.page
      .getByRole("button", {name: "Start reaction round"})
      .click();
    await expect(
      userPage.getByRole("button", {name: "Stay ready..."})
    ).toBeVisible();
    const armedBox = await getButtonBox(userPage, "Stay ready...");
    const armedFrameAnimation = await userPage
      .getByRole("button", {name: "Stay ready..."})
      .evaluate(
        (button) => window.getComputedStyle(button, "::before").animationName
      );
    expect(armedFrameAnimation).toBe("none");

    await expect(userPage.getByRole("button", {name: "Click!"})).toBeVisible({
      timeout: 7000
    });
    const signalBox = await getButtonBox(userPage, "Click!");
    expectStableBox(armedBox, signalBox);

    await finishReactionRoundWithHostWinner(hostPage.page, userPage);
    await hostPage.expectRoomHistory(roomID, {
      gamesPlayed: [
        {
          gameMode: "reaction",
          eligible: false,
          validReactions: expect.any(Number)
        }
      ]
    });
    const saved = await hostPage.getRoomHistory(roomID);
    expect(saved?.gamesPlayed?.[0]).not.toHaveProperty("winnerUsername");

    await expect(
      hostPage.page.getByRole("button", {name: "Rematch"})
    ).toBeVisible();
    await expect(
      hostPage.page.getByRole("button", {name: "Back to lobby"})
    ).toBeVisible();

    const celebration = hostPage.page.locator("#celebration");
    await expect(celebration).toBeVisible();
    const celebrationBox = await celebration.boundingBox();
    const viewport = hostPage.page.viewportSize();

    expect(celebrationBox).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(Math.round(celebrationBox!.width)).toEqual(viewport!.width);
    expect(Math.round(celebrationBox!.height)).toEqual(viewport!.height);

    await hostPage.page.getByRole("button", {name: "Back to lobby"}).click();

    await expect(
      hostPage.page.getByRole("button", {name: "Start reaction round"})
    ).toBeVisible();
    await expect(hostPage.page.getByText("Players (2/2)")).toBeVisible();
    await expect(hostPage.page.getByText("Host", {exact: true})).toBeVisible();
    await expect(
      hostPage.page.getByRole("button", {name: "Back to lobby"})
    ).not.toBeVisible();
    await expect(hostPage.page.getByText(/Winner:/i)).not.toBeVisible();
    await expect(celebration).toBeHidden();

    await expect(
      userPage.getByRole("button", {name: "Waiting for host"})
    ).toBeVisible();
    await expect(userPage.getByText("Players (2/2)")).toBeVisible();
    await expect(userPage.getByText("Host", {exact: true})).toBeVisible();
    await expect(userPage.getByText("Reaction results (2)")).not.toBeVisible();
    await expect(userPage.getByText(/Winner:/i)).not.toBeVisible();
  });

  test("Should preserve both reaction results when players click together", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomName = uniqueRoomName("reaction-simultaneous");
    const roomID = await hostPage.createRoom({
      gameMode: "reaction",
      roomName
    });

    await userPage
      .getByRole("button", {name: new RegExp(roomName, "i")})
      .click();
    await userPage.waitForURL(/\/game\//);
    expect(userPage.url().split("/").pop()).toEqual(roomID);

    await hostPage.page
      .getByRole("button", {name: "Start reaction round"})
      .click();

    const hostClickButton = hostPage.page.getByRole("button", {
      name: "Click!"
    });
    const userClickButton = userPage.getByRole("button", {name: "Click!"});

    await expect(hostClickButton).toBeVisible({timeout: 7000});
    await expect(userClickButton).toBeVisible({timeout: 7000});

    await hostPage.page.waitForTimeout(120);
    await Promise.all([hostClickButton.click(), userClickButton.click()]);

    await expect
      .poll(
        async () => {
          const room = await hostPage.getRoom(roomID);
          const round = getCurrentReactionRound(room);
          const results =
            round && typeof round === "object" && "results" in round
              ? (round.results as Record<string, {status?: string}>)
              : {};

          return Object.values(results).filter(
            (result) => result.status === "valid"
          ).length;
        },
        {timeout: 7000}
      )
      .toBe(2);

    await expect
      .poll(
        async () => {
          const room = await hostPage.getRoom(roomID);
          const round = getCurrentReactionRound(room);
          const results =
            round && typeof round === "object" && "results" in round
              ? (round.results as Record<string, {inputType?: string}>)
              : {};

          return Object.values(results)
            .map((result) => result.inputType)
            .sort()
            .join(",");
        },
        {timeout: 7000}
      )
      .toBe("click,click");

    await expect
      .poll(
        async () => {
          const room = await hostPage.getRoom(roomID);

          const round = getCurrentReactionRound(room);

          return round && typeof round === "object" && "status" in round
            ? round.status
            : undefined;
        },
        {timeout: 7000}
      )
      .toBe("ended");

    await expect(
      hostPage.page.getByText(/Your reaction was .* ms/i)
    ).toBeVisible();
    await expect(userPage.getByText(/Your reaction was .* ms/i)).toBeVisible();
  });

  test("Should record keyboard and tap reaction inputs", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomName = uniqueRoomName("reaction-input-types");
    const roomID = await hostPage.createRoom({
      gameMode: "reaction",
      roomName
    });

    await userPage
      .getByRole("button", {name: new RegExp(roomName, "i")})
      .click();
    await userPage.waitForURL(/\/game\//);
    expect(userPage.url().split("/").pop()).toEqual(roomID);

    await hostPage.page
      .getByRole("button", {name: "Start reaction round"})
      .click();

    const hostClickButton = hostPage.page.getByRole("button", {
      name: "Click!"
    });
    await expect(hostClickButton).toBeVisible({timeout: 7000});
    await expect(userPage.getByRole("button", {name: "Click!"})).toBeVisible({
      timeout: 7000
    });

    await hostPage.page.waitForTimeout(120);
    await userPage.keyboard.press("Space");
    await hostClickButton.dispatchEvent("pointerdown", {
      button: 0,
      pointerType: "touch"
    });

    await expect
      .poll(
        async () => {
          const room = await hostPage.getRoom(roomID);
          const round = getCurrentReactionRound(room);
          const results = Object.values(
            round && typeof round === "object" && "results" in round
              ? (round.results as Record<
                  string,
                  {username?: string; inputType?: string}
                >)
              : {}
          );

          return results
            .map((result) => `${result.username}:${result.inputType}`)
            .sort()
            .join(",");
        },
        {timeout: 7000}
      )
      .toBe("guesthost1:tap,guestuser1:key");

    await expect(
      userPage.getByText(/Your reaction was .* - key/i)
    ).toBeVisible();
    await expect(
      hostPage.page.getByText(/Your reaction was .* - tap/i)
    ).toBeVisible();
  });

  test("Should start next reaction round without stale results", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomName = uniqueRoomName("reaction-next-round");
    const roomID = await hostPage.createRoom({
      gameMode: "reaction",
      roomName
    });

    await userPage
      .getByRole("button", {name: new RegExp(roomName, "i")})
      .click();
    await userPage.waitForURL(/\/game\//);
    expect(userPage.url().split("/").pop()).toEqual(roomID);

    await hostPage.page
      .getByRole("button", {name: "Start reaction round"})
      .click();
    await finishReactionRoundWithHostWinner(hostPage.page, userPage);

    const roomBeforeRematch = await hostPage.getRoom(roomID);
    const completedRoundId = roomBeforeRematch?.reactionCurrentRoundId;
    expect(completedRoundId).toBeTruthy();
    const completedRound =
      roomBeforeRematch?.reactionRounds?.[completedRoundId!];
    expect(completedRound?.status).toBe("ended");
    const preservedRoomState = {
      gameMode: roomBeforeRematch?.gameMode,
      players: Object.keys(roomBeforeRematch?.listUsers ?? {}).sort(),
      roomName: roomBeforeRematch?.roomName,
      settings: roomBeforeRematch?.settings
    };

    await hostPage.page.getByRole("button", {name: "Rematch"}).click();

    await expect
      .poll(
        async () => {
          const room = await hostPage.getRoom(roomID);
          const nextRoundId = room?.reactionCurrentRoundId;

          return {
            ...preservedRoomState,
            completedRoundStatus:
              room?.reactionRounds?.[completedRoundId!]?.status,
            gameMode: room?.gameMode,
            hasFreshRound: Boolean(
              nextRoundId && nextRoundId !== completedRoundId
            ),
            nextRoundStatus: nextRoundId
              ? room?.reactionRounds?.[nextRoundId]?.status
              : null,
            players: Object.keys(room?.listUsers ?? {}).sort(),
            roomName: room?.roomName,
            settings: room?.settings
          };
        },
        {timeout: 7000}
      )
      .toEqual({
        ...preservedRoomState,
        completedRoundStatus: "ended",
        hasFreshRound: true,
        nextRoundStatus: "scheduled"
      });

    await expect(
      hostPage.page.getByRole("button", {name: "Stay ready..."})
    ).toBeVisible();
    await expect(hostPage.page.getByText("Players (2/2)")).toBeVisible();
    await expect(
      hostPage.page.getByRole("button", {name: "Back to lobby"})
    ).not.toBeVisible();
    await expect(hostPage.page.getByText(/Winner:/i)).not.toBeVisible();
    await expect(hostPage.page.locator("#celebration")).toBeHidden();
  });

  test("Should create a room with password", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const pwd = "123456";
    const roomName = uniqueRoomName("password-room");
    const roomID = await hostPage.createRoom({password: pwd, roomName});

    const card = userPage.getByRole("button", {
      name: new RegExp(roomName, "i")
    });
    await expect(card).toHaveAccessibleName(/Password required/);
    await card.click();
    await userPage.locator("#swal2-input").fill(pwd);
    await userPage.getByRole("button", {name: "Enter"}).click();
    await userPage.waitForURL(/\/game\//);

    expect(userPage.url().split("/").pop()).toEqual(roomID);
  });

  test("Should remove the selected player only after confirmation", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomName = uniqueRoomName("remove-player-room");
    const roomID = await hostPage.createRoom({roomName});

    await expect(hostPage.page.getByText("Press start to play")).toBeVisible();

    await userPage
      .getByRole("button", {name: new RegExp(roomName, "i")})
      .click();
    await userPage.waitForURL(/\/game\//);

    expect(userPage.url().split("/").pop()).toEqual(roomID);
    await expect(
      userPage.getByRole("button", {name: "Kick"})
    ).not.toBeVisible();

    await hostPage.page.getByRole("button", {name: "Kick guestuser1"}).click();
    const confirmation = hostPage.page.getByRole("dialog", {
      name: "Remove this player?"
    });
    await expect(
      confirmation.getByText("guestuser1", {exact: true})
    ).toBeVisible();
    await expect(userPage.getByText("Players (2/2)")).toBeVisible();
    await confirmation.getByRole("button", {name: "Kick", exact: true}).click();

    await expect(hostPage.page.getByText("Players (1/2)")).toBeVisible();
    await expect(
      userPage.getByText("You have been removed by the host")
    ).toBeVisible();
  });

  test("Should enter room with password by invite link", async ({
    hostPage,
    userPage
  }) => {
    const roomID = await hostPage.createRoom({
      password: "123",
      keepInvitePrompt: true
    });
    await observeAnalytics(userPage.page);
    let inviteLink = "";
    await hostPage.page.exposeFunction("saveTestInvite", (value: string) => {
      inviteLink = value;
    });
    await hostPage.page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: (
            window as Window & {
              saveTestInvite?: (link: string) => Promise<void>;
            }
          ).saveTestInvite
        }
      });
    });
    await hostPage.page
      .getByTestId("room-invite-prompt")
      .getByRole("button", {name: "Invite friends"})
      .click();

    await expect.poll(() => inviteLink).toContain(`/game/${roomID}?invite=`);
    await expect(
      hostPage.page.getByText("Link copied to clipboard!")
    ).toBeVisible();
    const invitation = new URL(inviteLink);
    expect(invitation.searchParams.has("pwd")).toBe(false);
    expect(invitation.hash).toMatch(/^#pwd=.+/);
    const entry = await userPage.page.goto(inviteLink);
    expect(entry?.headers()["referrer-policy"]).toBe("no-referrer");
    expect(entry?.request().url()).not.toContain("pwd=");
    await expect
      .poll(async () =>
        (await readAnalytics(userPage.page))
          .filter((event) => event.name === "room_joined")
          .map((event) => event.params)
      )
      .toMatchObject([{viaInvite: 1, withPassword: 1}]);
    expect(JSON.stringify(await readAnalytics(userPage.page))).not.toContain(
      roomID
    );
    await expect(userPage.page).toHaveURL(
      new URL(`/game/${roomID}`, inviteLink).href
    );
    await expect(hostPage.page.getByText("Players (2/2)")).toBeVisible();

    await expect(
      userPage.page.getByText("Enter the password")
    ).not.toBeVisible();
    await hostPage.page.getByRole("button", {name: "Start!"}).click();
    await expect(
      userPage.page.getByRole("button", {name: "Click", exact: true})
    ).toBeEnabled({timeout: 8000});
  });

  test("Should enter room with password by link asking for password", async ({
    hostPage,
    userPage
  }) => {
    const pwd = "123";
    const roomID = await hostPage.createRoom({password: pwd});

    await userPage.page.goto(`/game/${roomID}`);

    await expect(userPage.page.getByText("Enter the password")).toBeVisible();

    await userPage.page.locator("#swal2-input").fill(pwd);
    await userPage.page.getByRole("button", {name: "Enter"}).click();
    await expect(hostPage.page.getByText("Players (2/2)")).toBeVisible();
    await expect(userPage.page.getByText("Players (2/2)")).toBeVisible();

    await expect(
      userPage.page.getByText("Enter the password")
    ).not.toBeVisible();
  });

  for (const role of ["guest", "host"] as const) {
    test(
      "rapid clicks trigger one exit for the " + role,
      async ({hostPage, userPage}) => {
        const host = hostPage.page;
        const guest = userPage.page;
        const player = role === "host" ? host : guest;
        await observeAnalytics(player);
        const roomName = uniqueRoomName("fast-click-room");
        const id = await hostPage.createRoom({roomName});
        await userPage.openRoomByName(roomName);
        await expect(guest.getByText("Players (2/2)")).toBeVisible();
        await startAndClickRapidly(host, player);

        const notice = player.getByRole("dialog", {
          name: "Clicks too close together"
        });
        await expect(notice).toBeVisible();
        await expect(notice).toContainText("You can play again.");
        await expect(player).toHaveURL(/\/$/);
        const events = (await readAnalytics(player)).filter(
          (event) => event.name === "kicked_suspicion_hack"
        );
        expect(events).toMatchObject([{params: {gameMode: "classic-speed"}}]);
        expect(JSON.stringify(events)).not.toContain(id);

        if (role === "host") {
          await expect.poll(() => hostPage.getRoom(id)).toBeNull();
          await expect(guest).toHaveURL(/\/$/);
          await expect(
            guest.getByText("Clicks too close together")
          ).toHaveCount(0);
        } else {
          await expect(host.getByText("Players (1/2)")).toBeVisible();
          const room = (await hostPage.getRoom(id))!;
          expect(Object.keys(room.listUsers ?? {})).toEqual([
            (await hostPage.getHostLease(id))!.ownerId
          ]);
        }
        await notice.getByRole("button", {name: "Accept"}).click();
        await expect(notice).toHaveCount(0);
      }
    );
  }

  test("Should update timer in settings and both users update timer in room", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomName = uniqueRoomName("timer-room");
    await hostPage.createRoom({roomName});

    await userPage
      .getByRole("button", {name: new RegExp(roomName, "i")})
      .click();
    await userPage.waitForURL(/\/game\//);
    await expect(hostPage.page.getByText("guestuser1")).toBeVisible();

    await hostPage.page
      .getByRole("button", {name: "Settings", exact: true})
      .click();
    await hostPage.page.getByLabel("Timer").selectOption({value: "15"});
    await hostPage.page.getByRole("button", {name: "Save settings"}).click();
    await expect(hostPage.page.getByText("Settings updated")).toBeVisible();

    await expect(userPage.getByText("00:15")).toBeVisible({timeout: 10000});
    await expect(hostPage.page.getByText("00:15")).toBeVisible({
      timeout: 10000
    });
  });

  test("Should delete a stale room from the modern room list without history", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomName = uniqueRoomName("ghost-room-stale");
    const roomID = await hostPage.createRoom({roomName});

    await userPage.goto("about:blank");
    await hostPage.closeWithExpiredLease(roomID);
    await userPage.goto("/");

    await expect(
      userPage.getByRole("button", {name: new RegExp(roomName, "i")})
    ).not.toBeVisible();
    await expect
      .poll(() => hostPage.getRoom(roomID), {timeout: 15_000})
      .toBeNull();

    expect(await hostPage.getRoomHistory(roomID)).toBeNull();
  });

  test("Should resume an interrupted stale room cleanup", async ({
    hostPage,
    userPage: {page: userPage}
  }) => {
    const roomID = `cleanup-recovery-${Date.now()}`;
    const removed = Date.now() - 90_000;

    await hostPage.setRawRoomAsAdmin(roomID, {
      cleanupTombstone: {
        closedAt: removed,
        version: 1
      }
    });

    await userPage.goto("/");

    await expect
      .poll(() => hostPage.getRoom(roomID), {timeout: 15_000})
      .toBeNull();
    expect(await hostPage.getRoomHistory(roomID)).toBeNull();
  });

  test.describe("legacy room compatibility and lifecycle cleanup", () => {
    test("Should route legacy rooms without game mode to classic-speed", async ({
      hostPage,
      userPage: {page: userPage}
    }) => {
      const roomID = await hostPage.createRoom();
      await hostPage.makeRoomLegacy(roomID);

      await userPage.goto(`/game/${roomID}`);
      await userPage.waitForURL(/\/game\//);

      await expect(
        hostPage.page.getByText("Press start to play")
      ).toBeVisible();
      await hostPage.page.getByText("Start!").click();

      await expect(
        userPage.getByRole("button", {name: "Click", exact: true})
      ).toBeEnabled({timeout: 10000});
    });

    test("Should reevaluate a disconnect grace deadline without another write", async ({
      hostPage,
      userPage: {page: userPage}
    }) => {
      const roomName = uniqueRoomName("disconnect-grace-room");
      const roomID = await hostPage.createRoom({roomName});
      const hostLease = await hostPage.getHostLease(roomID);

      expect(hostLease).not.toBeNull();

      await hostPage.closeAndWaitForDisconnect(roomID, hostLease!.sessionId);
      await hostPage.renewHostLease(roomID, Date.now() - 26_000);
      await hostPage.setDisconnectSignal(
        roomID,
        hostLease!.sessionId,
        Date.now() - 25_000
      );
      await userPage.goto("/");

      const roomCard = userPage.getByRole("button", {
        name: new RegExp(roomName, "i")
      });
      await expect(roomCard).toBeVisible();
      await expect(roomCard).not.toBeVisible({timeout: 10_000});
      await expect.poll(() => hostPage.getRoom(roomID)).toBeNull();
    });

    test("Should reject a stale room direct link before joining", async ({
      hostPage,
      userPage: {page: userPage}
    }) => {
      const roomName = uniqueRoomName("stale-room-direct");
      const roomID = await hostPage.createRoom({roomName});
      const hostLease = await hostPage.getHostLease(roomID);

      expect(hostLease).not.toBeNull();

      await hostPage.closeAndWaitForDisconnect(roomID, hostLease!.sessionId);
      await hostPage.renewHostLease(roomID, Date.now() - 32_000);
      await hostPage.setDisconnectSignal(
        roomID,
        hostLease!.sessionId,
        Date.now() - 31_000
      );
      await userPage.goto(`/game/${roomID}`);

      await userPage.waitForURL("/");
      await expect.poll(() => hostPage.getRoom(roomID)).toBeNull();
    });

    test("Should preserve a room when the host recovers before grace expires", async ({
      hostPage,
      userPage: {page: userPage}
    }) => {
      const roomName = uniqueRoomName("disconnect-grace-recovery");
      const roomID = await hostPage.createRoom({roomName});
      const hostLease = await hostPage.getHostLease(roomID);

      expect(hostLease).not.toBeNull();

      await hostPage.closeAndWaitForDisconnect(roomID, hostLease!.sessionId);
      await hostPage.renewHostLease(roomID, Date.now() - 26_000);
      await hostPage.setDisconnectSignal(
        roomID,
        hostLease!.sessionId,
        Date.now() - 25_000
      );
      await userPage.goto("/");

      const roomCard = userPage.getByRole("button", {
        name: new RegExp(roomName, "i")
      });
      await expect(roomCard).toBeVisible();

      await hostPage.renewHostLease(roomID);
      await hostPage.removeDisconnectSignals(roomID);
      await userPage.waitForTimeout(6000);

      await expect(roomCard).toBeVisible();
      await expect
        .poll(() => hostPage.getDisconnectSignal(roomID, hostLease!.sessionId))
        .toBeNull();
      await hostPage.removeRoom(roomID);
    });

    test("Should replace the host session and ignore obsolete renewals and signals", async ({
      hostPage,
      userPage: {page: userPage}
    }) => {
      const roomName = uniqueRoomName("replacement-session-room");
      const roomID = await hostPage.createRoom({roomName});
      const initialLease = await hostPage.getHostLease(roomID);
      const room = await hostPage.getRoom(roomID);

      expect(initialLease).not.toBeNull();
      expect(room?.ownerUser?.key).toBeTruthy();

      // A new document reclaims the room with a fresh ID. Restoring the
      // previous ID would also let a duplicate tab renew the new lease.
      await hostPage.page.goto("/");
      await hostPage.replaceHostLeaseSession(roomID, "obsolete-session");
      await hostPage.page.goto("/game/" + roomID);
      await expect(
        hostPage.page.getByRole("button", {name: "Settings", exact: true})
      ).toBeVisible();
      await expect
        .poll(async () =>
          (await hostPage.getHostLease(roomID))?.sessionId.startsWith(
            initialLease!.ownerId + "-"
          )
        )
        .toBe(true);
      const reclaimed = (await hostPage.getHostLease(roomID))!;
      expect(reclaimed.ownerId).toBe(initialLease!.ownerId);
      expect(reclaimed.sessionId).not.toBe(initialLease!.sessionId);
      await expect(
        hostPage.attemptLeaseRenewal(
          roomID,
          initialLease!.ownerId,
          initialLease!.sessionId
        )
      ).resolves.toBe(false);

      await hostPage.setDisconnectSignal(
        roomID,
        "obsolete-session",
        Date.now() - 31_000
      );
      await userPage.goto("/");
      await expect(
        userPage.getByRole("button", {name: new RegExp(roomName, "i")})
      ).toBeVisible();

      await expect(
        hostPage.attemptLeaseRenewal(
          roomID,
          room!.ownerUser.key!,
          "obsolete-session"
        )
      ).resolves.toBe(false);
      expect((await hostPage.getHostLease(roomID))?.sessionId).toBe(
        reclaimed.sessionId
      );

      await hostPage.removeRoom(roomID);
    });

    test("Should not recreate a room after deletion when an obsolete heartbeat arrives", async ({
      hostPage,
      userPage: {page: userPage}
    }) => {
      const roomName = uniqueRoomName("deleted-room-no-recreate");
      const roomID = await hostPage.createRoom({roomName});
      const initialLease = await hostPage.getHostLease(roomID);
      const room = await hostPage.getRoom(roomID);

      expect(initialLease).not.toBeNull();
      expect(room?.ownerUser?.key).toBeTruthy();

      await userPage.goto("about:blank");
      await hostPage.closeWithExpiredLease(roomID);
      await userPage.goto("/");
      await expect.poll(() => hostPage.getRoom(roomID)).toBeNull();

      await expect(
        hostPage.attemptLeaseRenewal(
          roomID,
          room!.ownerUser.key!,
          initialLease!.sessionId
        )
      ).resolves.toBe(false);
      await expect.poll(() => hostPage.getRoom(roomID)).toBeNull();
    });

    test("Should preserve a young pre-lease room with only legacy host evidence", async ({
      hostPage,
      userPage: {page: userPage}
    }) => {
      const roomName = uniqueRoomName("young-legacy-presence");
      const roomID = await hostPage.createRoom({roomName});

      await hostPage.page.close();
      await hostPage.patchRoomLifecycle(roomID, {
        created: Date.now() - 60 * 60 * 1000,
        hostLease: null,
        hostConnectionId: "legacy-host-only",
        hostDisconnectedAt: null
      });
      await userPage.goto("/");

      await expect(
        userPage.getByRole("button", {name: new RegExp(roomName, "i")})
      ).toBeVisible();
      await expect
        .poll(async () => (await hostPage.getRoom(roomID))?.hostConnectionId)
        .toBe("legacy-host-only");
      await hostPage.removeRoom(roomID);
    });

    test("Should bootstrap a lease when the authenticated owner opens a legacy room", async ({
      hostPage
    }) => {
      const roomName = uniqueRoomName("legacy-bootstrap-room");
      const roomID = await hostPage.createRoom({roomName});

      await hostPage.patchRoomLifecycle(roomID, {
        hostLease: null,
        hostConnectionId: "legacy-host-only",
        hostDisconnectedAt: null
      });
      await hostPage.page.goto(`/game/${roomID}`);
      await hostPage.page.waitForURL(/\/game\//);

      await expect.poll(() => hostPage.getHostLease(roomID)).not.toBeNull();
      await hostPage.removeRoom(roomID);
    });

    test("Should clean an old pre-lease room even when a stale hostConnectionId remains", async ({
      hostPage,
      userPage: {page: userPage}
    }) => {
      const roomName = uniqueRoomName("legacy-connection-ghost");
      const roomID = await hostPage.createRoom({roomName});

      await hostPage.page.close();
      await hostPage.patchRoomLifecycle(roomID, {
        created: Date.now() - 25 * 60 * 60 * 1000,
        hostLease: null,
        hostConnectionId: "stale-legacy-connection",
        hostDisconnectedAt: null
      });
      await userPage.goto("/");

      await expect(
        userPage.getByRole("button", {name: new RegExp(roomName, "i")})
      ).not.toBeVisible();
      await expect.poll(() => hostPage.getRoom(roomID)).toBeNull();
    });

    test("Should clean a legacy ghost room from the modern list without history", async ({
      hostPage,
      userPage: {page: userPage}
    }) => {
      const roomName = uniqueRoomName("legacy-ghost-modern");
      const roomID = await hostPage.createRoom({roomName});

      await hostPage.page.close();
      await hostPage.patchRoomLifecycle(roomID, {
        created: Date.now() - 25 * 60 * 60 * 1000,
        hostLease: null,
        hostConnectionId: null,
        hostDisconnectedAt: null
      });
      await userPage.goto("/");

      await expect(
        userPage.getByRole("button", {name: new RegExp(roomName, "i")})
      ).not.toBeVisible();
      await expect.poll(() => hostPage.getRoom(roomID)).toBeNull();
      expect(await hostPage.hasRoomHistory(roomID)).toBe(false);
    });

    test("Should clean a concurrent legacy ghost room idempotently", async ({
      hostPage,
      userPage: {page: userPage}
    }) => {
      const roomName = uniqueRoomName("legacy-ghost-concurrent");
      const roomID = await hostPage.createRoom({roomName});

      await hostPage.page.close();
      await hostPage.patchRoomLifecycle(roomID, {
        created: Date.now() - 25 * 60 * 60 * 1000,
        hostLease: null,
        hostConnectionId: null,
        hostDisconnectedAt: null
      });
      const secondViewer = await userPage.context().newPage();

      await Promise.all([userPage.goto("/"), secondViewer.goto("/")]);
      await expect.poll(() => hostPage.getRoom(roomID)).toBeNull();
      await secondViewer.close();
    });
  });
});
