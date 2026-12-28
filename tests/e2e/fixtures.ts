/* eslint-disable import/export */
import {expect, test as base, type Page} from "@playwright/test";
import {getApp, getApps, initializeApp} from "firebase/app";
import {
  connectDatabaseEmulator,
  getDatabase,
  ref,
  runTransaction
} from "firebase/database";
import {
  getApps as getAdminApps,
  initializeApp as initializeAdminApp
} from "firebase-admin/app";
import {getAuth as getAdminAuth} from "firebase-admin/auth";
import {getDatabase as getAdminDatabase} from "firebase-admin/database";
import {getFirestore as getAdminFirestore} from "firebase-admin/firestore";

import type {
  Game,
  HostDisconnectSignal,
  HostLease,
  RoomLifecycleSnapshot
} from "interfaces";
import {HOST_LEASE_EXPIRY_MS} from "lib/game/hostPresence";
import {emulatorConfig} from "resources/config";

import {authenticate} from "./auth.utils";

const TEST_DATABASE_URL = emulatorConfig.databaseURL;
const TEST_PROJECT_ID = emulatorConfig.projectId;

const getTestDatabase = () => {
  const app =
    getApps().length === 0
      ? initializeApp({
          ...emulatorConfig,
          databaseURL: TEST_DATABASE_URL,
          projectId: TEST_PROJECT_ID
        })
      : getApp();
  const db = getDatabase(app, TEST_DATABASE_URL);

  try {
    connectDatabaseEmulator(db, "localhost", 9000);
  } catch {
    // Firebase only allows connecting each app instance to the emulator once.
  }

  return db;
};

const getTestAdminApp = () => {
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
  process.env.FIREBASE_DATABASE_EMULATOR_HOST = "127.0.0.1:9000";

  return (
    getAdminApps().find(({name}) => name === "click-battle-e2e") ??
    initializeAdminApp(
      {databaseURL: TEST_DATABASE_URL, projectId: TEST_PROJECT_ID},
      "click-battle-e2e"
    )
  );
};

export const getTestAdminAuth = () => {
  process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
  return getAdminAuth(getTestAdminApp());
};

export const getTestAdminFirestore = () => {
  const app = getTestAdminApp();

  return getAdminFirestore(app);
};

const getTestAdminDatabase = () => getAdminDatabase(getTestAdminApp());

class GenericPage {
  page: Page;
  private readonly createdRooms = new Set<string>();

  constructor(page: Page) {
    this.page = page;
  }

  async createRoom(options?: {
    password?: string;
    gameMode?: "classic-speed" | "reaction";
    roomName?: string;
    keepInvitePrompt?: boolean;
  }): Promise<string> {
    const invitePrompt = this.page.getByTestId("room-invite-prompt");
    if (await invitePrompt.isVisible()) {
      await invitePrompt
        .getByRole("button", {name: "Continue waiting"})
        .click();
    }

    if (options?.roomName) {
      await this.page
        .getByRole("textbox", {name: "Room name"})
        .fill(options.roomName);
    }

    if (options?.password) {
      await this.page
        .getByRole("textbox", {name: "Password"})
        .fill(options.password);
    }

    if (options?.gameMode) {
      const modeName =
        options.gameMode === "reaction" ? "Reaction Battle" : "Speed Battle";
      const mode = this.page.getByRole("radio", {name: modeName});
      await mode.click();
      await expect(mode).toBeChecked();
    }

    const createButton = this.page.getByRole("button", {name: "Create game"});
    await expect(createButton).toBeVisible();
    await Promise.all([this.page.waitForURL(/\/game\//), createButton.click()]);

    const roomID = this.trackCreatedRoom();

    if (!options?.keepInvitePrompt) {
      // The URL changes before the first live snapshot arrives.
      await expect(invitePrompt).toBeVisible({timeout: 15000});
      const continueWaiting = invitePrompt.getByRole("button", {
        name: "Continue waiting"
      });
      await expect(continueWaiting).toBeVisible();
      await continueWaiting.click();
    }

    return roomID;
  }

  // Call this after a successful creation when the test must operate
  // the form itself (e.g. a real pointer or a delayed connection).
  trackCreatedRoom() {
    const path = new URL(this.page.url()).pathname;
    const roomID = path.match(/^\/game\/([A-Za-z0-9_-]{20})$/)?.[1];
    if (!roomID) throw Error("Expected a freshly allocated room key");
    this.createdRooms.add(roomID);
    return roomID;
  }

  // A test that closes its host can leave a disconnect signal after the
  // room disappears. Only clean up push keys allocated by this fixture.
  async clearCreatedRooms() {
    if (!this.createdRooms.size) return;
    const db = getTestAdminDatabase();
    if (
      !TEST_PROJECT_ID.startsWith("demo-") ||
      process.env.FIREBASE_DATABASE_EMULATOR_HOST !== "127.0.0.1:9000"
    ) {
      throw Error("Room teardown requires the local database emulator");
    }
    const removals: Record<string, null> = {};
    for (const key of this.createdRooms) {
      removals["games/" + key] = null;
      removals["roomHostDisconnects/" + key] = null;
    }
    await db.ref().update(removals);
    this.createdRooms.clear();
  }

  async openRoomByName(roomName: string) {
    await this.page
      .getByRole("button", {name: new RegExp(roomName, "i")})
      .click();
  }

  async makeRoomLegacy(roomID: string) {
    const roomRef = getTestAdminDatabase().ref(`games/${roomID}`);
    const snapshot = await roomRef.once("value");
    const room = snapshot.val();

    if (!room) {
      throw new Error(`Room ${roomID} not found`);
    }

    const {
      gameMode: _gameMode,
      modeSettings: _modeSettings,
      ...legacyRoom
    } = room;
    await roomRef.set(legacyRoom);
  }

  async getRoom(roomID: string): Promise<Game | null> {
    const snapshot = await getTestAdminDatabase()
      .ref(`games/${roomID}`)
      .once("value");

    return snapshot.val() as Game | null;
  }

  async setRawRoom(roomID: string, room: Partial<Game>) {
    await getTestAdminDatabase().ref(`games/${roomID}`).set(room);
  }

  async setRawRoomAsAdmin(roomID: string, room: Record<string, unknown>) {
    await getTestAdminDatabase().ref(`games/${roomID}`).set(room);
  }

  async patchRoomLifecycle(roomID: string, lifecycle: RoomLifecycleSnapshot) {
    await getTestAdminDatabase().ref(`games/${roomID}`).update(lifecycle);
  }

  async getHostLease(roomID: string): Promise<HostLease | null> {
    const snapshot = await getTestAdminDatabase()
      .ref(`games/${roomID}/hostLease`)
      .once("value");

    return snapshot.val() as HostLease | null;
  }

  async setHostLease(roomID: string, hostLease: HostLease | null) {
    await getTestAdminDatabase()
      .ref(`games/${roomID}/hostLease`)
      .set(hostLease);
  }

  async closeWithExpiredLease(roomID: string) {
    const lease = await this.getHostLease(roomID);
    if (!lease) {
      throw new Error(`Room ${roomID} does not have a host lease`);
    }

    await this.closeAndWaitForDisconnect(roomID, lease.sessionId);
    // Model expiry with no disconnect. A signal produced by closing the
    // browser would give the host a fresh grace period, even on an old lease.
    const lastRenewedAt = Date.now() - HOST_LEASE_EXPIRY_MS - 1_000;
    await getTestAdminDatabase()
      .ref()
      .update({
        [`games/${roomID}/created`]: lastRenewedAt - 1_000,
        [`games/${roomID}/hostLease/claimedAt`]: lastRenewedAt - 1_000,
        [`games/${roomID}/hostLease/lastRenewedAt`]: lastRenewedAt,
        [`roomHostDisconnects/${roomID}/${lease.sessionId}`]: null
      });
  }

  async renewHostLease(roomID: string, renewedAt = Date.now()) {
    const hostLease = await this.getHostLease(roomID);

    if (!hostLease) {
      throw new Error(`Room ${roomID} does not have a host lease`);
    }

    await this.setHostLease(roomID, {
      ...hostLease,
      lastRenewedAt: renewedAt
    });
  }

  async replaceHostLeaseSession(roomID: string, sessionID: string) {
    const hostLease = await this.getHostLease(roomID);

    if (!hostLease) {
      throw new Error(`Room ${roomID} does not have a host lease`);
    }

    await this.setHostLease(roomID, {
      ...hostLease,
      sessionId: sessionID,
      claimedAt: Date.now(),
      lastRenewedAt: Date.now()
    });
  }

  async attemptLeaseRenewal(
    roomID: string,
    ownerID: string,
    sessionID: string
  ): Promise<boolean> {
    const result = await runTransaction(
      ref(getTestDatabase(), `games/${roomID}/hostLease`),
      (current: HostLease | null) => {
        if (!current) {
          return;
        }

        if (current.ownerId !== ownerID || current.sessionId !== sessionID) {
          return;
        }

        return {
          ...current,
          lastRenewedAt: Date.now()
        };
      },
      {applyLocally: false}
    );

    return result.committed;
  }

  async getDisconnectSignal(
    roomID: string,
    sessionID: string
  ): Promise<HostDisconnectSignal | null> {
    const snapshot = await getTestAdminDatabase()
      .ref(`roomHostDisconnects/${roomID}/${sessionID}`)
      .once("value");

    return snapshot.val() as HostDisconnectSignal | null;
  }

  async closeAndWaitForDisconnect(roomID: string, sessionID: string) {
    await this.page.close();
    // The socket may close after Playwright reports the tab closed. Wait for
    // Firebase to apply the server timestamp before ageing the fixture.
    await expect
      .poll(
        async () =>
          (await this.getDisconnectSignal(roomID, sessionID))?.disconnectedAt,
        {timeout: 10000}
      )
      .toEqual(expect.any(Number));
  }

  async setDisconnectSignal(
    roomID: string,
    sessionID: string,
    disconnectedAt: number
  ) {
    await getTestAdminDatabase()
      .ref(`roomHostDisconnects/${roomID}/${sessionID}`)
      .set({disconnectedAt});
  }

  async removeDisconnectSignals(roomID: string) {
    await getTestAdminDatabase().ref(`roomHostDisconnects/${roomID}`).remove();
  }

  async removeRoom(roomID: string) {
    await getTestAdminDatabase().ref(`games/${roomID}`).remove();
  }

  async hasRoomHistory(roomID: string) {
    const snapshot = await getTestAdminFirestore()
      .collection("rooms")
      .doc(roomID)
      .get();

    return snapshot.exists;
  }

  async setRoomHistory(roomID: string, data: Record<string, unknown>) {
    await getTestAdminFirestore().collection("rooms").doc(roomID).set(data);
  }

  // Firestore commits run after the realtime result. A busy local emulator
  // can take more than five seconds even when the UI finished on time.
  async expectRoomHistory(roomID: string, expected: Record<string, unknown>) {
    await expect
      .poll(() => this.getRoomHistory(roomID), {
        timeout: 15_000,
        message: "Expected the completed round or room exit in Firestore"
      })
      .toMatchObject(expected);
  }

  async getRoomHistory(roomID: string) {
    const snapshot = await getTestAdminFirestore()
      .collection("rooms")
      .doc(roomID)
      .get();

    return snapshot.exists ? snapshot.data() : null;
  }
}

class HostPage extends GenericPage {}

class UserPage extends GenericPage {}

type MyFixtures = {
  hostPage: HostPage;
  userPage: UserPage;
};

export * from "@playwright/test";
export const test = base.extend<MyFixtures>({
  hostPage: async ({browser, baseURL}, use) => {
    const context = await browser.newContext();
    const hostPage = new HostPage(await context.newPage());
    try {
      await authenticate(hostPage.page, "host", baseURL);
      await use(hostPage);
    } finally {
      await context.close();
      await hostPage.clearCreatedRooms();
    }
  },
  userPage: async ({browser, baseURL}, use) => {
    const context = await browser.newContext();
    const userPage = new UserPage(await context.newPage());
    try {
      await authenticate(userPage.page, "user", baseURL);
      await use(userPage);
    } finally {
      await context.close();
      await userPage.clearCreatedRooms();
    }
  }
});
