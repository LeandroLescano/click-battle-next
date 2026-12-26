import type {FirebaseApp} from "firebase/app";
import {connectAuthEmulator, getAuth} from "firebase/auth";
import {connectDatabaseEmulator, getDatabase} from "firebase/database";
import {connectFirestoreEmulator, getFirestore} from "firebase/firestore";

export function connectPlayerEmulators(app: FirebaseApp) {
  const auth = getAuth(app);
  // Fast Refresh can re-evaluate this module with the same initialized app.
  if (auth.emulatorConfig) return;
  connectFirestoreEmulator(getFirestore(app), "localhost", 8080);
  connectDatabaseEmulator(getDatabase(app), "localhost", 9000);
  connectAuthEmulator(auth, "http://localhost:9099", {disableWarnings: true});
}
