import {initializeApp, getApps, cert} from "firebase-admin/app";

import {emulatorConfig} from "resources/config";

export function customInitApp() {
  if (getApps().length > 0) return;
  if (process.env.NODE_ENV === "development") {
    process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080";
    process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
    process.env.FIREBASE_DATABASE_EMULATOR_HOST = "127.0.0.1:9000";
    initializeApp({
      projectId: emulatorConfig.projectId,
      databaseURL: emulatorConfig.databaseURL
    });
    return;
  }
  initializeApp({
    credential: cert({
      projectId: process.env.PROJECT_ID,
      privateKey: process.env.PRIVATE_KEY?.replace(/\\n/g, "\n"),
      clientEmail: process.env.CLIENT_EMAIL
    }),
    databaseURL: process.env.DATABASE_URL,
    storageBucket: process.env.STORAGE_BUCKET
  });
}
