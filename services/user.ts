import {GameUser, MaxScore} from "@leandrolescano/click-battle-core";
import type {User} from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  runTransaction,
  Timestamp,
  getDocsFromServer,
  limit,
  getFirestore,
  query,
  updateDoc,
  where
} from "firebase/firestore";

import {mergeMaxScores} from "lib/game/compatMaxScores";

const PATH = "users";

const getUserByEmail = async (email: string): Promise<GameUser | null> => {
  const usersCollection = collection(getFirestore(), PATH);
  const q = query(usersCollection, where("email", "==", email), limit(2));

  return await getDocsFromServer(q).then((snapshot) => {
    if (snapshot.empty) return null;
    if (snapshot.size !== 1) throw Error("Ambiguous profile");

    return {
      ...(snapshot.docs[0].data() as GameUser),
      key: snapshot.docs[0].id
    };
  });
};

export const isUsernameAvailable = async (
  username: string
): Promise<boolean> => {
  const usersCollection = collection(getFirestore(), PATH);
  const q = query(usersCollection, where("username", "==", username), limit(1));

  return await getDocsFromServer(q).then((snapshot) => {
    return snapshot.empty;
  });
};

// Read the latest scores in the transaction so simultaneous saves cannot
// replace a record set in another tab. Never store undefined in a profile.
export const saveScoreChanges = async (
  key: string,
  scores: MaxScore[],
  points: {earned: number} | {guest: number},
  session?: Pick<GameUser, "providers" | "lastLogin">
): Promise<GameUser> => {
  const db = getFirestore();
  const target = doc(db, PATH, key);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(target);
    if (!snapshot.exists()) throw new Error("Profile no longer exists");
    const account = snapshot.data() as GameUser;
    const existingPoints = account.points ?? 0;
    const changes = {
      ...session,
      maxScores: mergeMaxScores(account.maxScores, scores),
      points:
        "earned" in points
          ? existingPoints + points.earned
          : Math.max(existingPoints, points.guest)
    };
    transaction.update(target, changes);
    return {...account, ...changes, key};
  });
};

export async function loadAccount(identity: User, login?: {guest?: GameUser}) {
  const {email, providerData} = identity;
  if (!email) throw new Error("An email address is required");
  const existing = await getUserByEmail(email);
  const now = Timestamp.now();
  const providers = providerData.map(({providerId}) => providerId);
  if (existing?.key) {
    if (!login) {
      void updateUser(existing.key, {lastSession: now}).catch(() => {
        /* Optional activity timestamp. */
      });
      return {profile: existing, created: false};
    }
    const {guest} = login;
    const changes = {providers, lastLogin: now};
    if (guest?.maxScores?.length || guest?.points) {
      const profile = await saveScoreChanges(
        existing.key,
        guest.maxScores ?? [],
        {guest: guest.points ?? 0},
        changes
      );
      return {profile, created: false};
    }
    await updateUser(existing.key, changes);
    return {profile: {...existing, ...changes}, created: false};
  }
  // A passive session restore must never recreate a deleted profile.
  if (!login) throw new Error("Profile not found");
  const {guest} = login;
  const profile: GameUser = {
    email,
    providers,
    created: now,
    updated: now,
    lastLogin: now,
    username: guest?.username ?? "",
    points: guest?.points ?? 0,
    maxScores: mergeMaxScores(guest?.maxScores)
  };
  const key = (await addDoc(collection(getFirestore(), PATH), profile)).id;
  return {profile: {...profile, key}, created: true};
}

export const updateUser = async (key: string, user: Partial<GameUser>) => {
  const userDoc = doc(getFirestore(), PATH, key);

  await updateDoc(userDoc, {...user});
};
