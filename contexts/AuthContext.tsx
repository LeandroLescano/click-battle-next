"use client";

import {GameUser} from "@leandrolescano/click-battle-core";
import {getApp, getApps, initializeApp} from "firebase/app";
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as authSignOut,
  type AuthError,
  type OAuthCredential,
  signInAnonymously as authSignInAnonymously,
  TwitterAuthProvider,
  GithubAuthProvider,
  linkWithCredential,
  connectAuthEmulator,
  updateProfile
} from "firebase/auth";
import {connectDatabaseEmulator, getDatabase} from "firebase/database";
import {connectFirestoreEmulator, getFirestore} from "firebase/firestore";
import React, {
  useState,
  useEffect,
  useContext,
  createContext,
  useRef
} from "react";
import {useTranslation} from "react-i18next";
import Swal from "sweetalert2";

import {useTheme} from "contexts/ThemeContext";
import {firebaseConfig} from "resources/config";
import {initializeSiteMeasurement, trackEvent} from "services/analytics";
import {loadAccount, updateUser} from "services/user";

export type AuthProviders = keyof typeof AUTH_PROVIDERS;

interface AuthContextState {
  user: User | null;
  gameUser?: GameUser;
  loading: boolean;
  isAuthenticated: boolean;
  signInWithProvider: (provider?: AuthProviders) => Promise<void>;
  signInAnonymously: () => Promise<void>;
  signOut: VoidFunction;
  createUsername: (
    username: string,
    isAnonymously: boolean
  ) => Promise<boolean>;
  updateGameUser: (props: Partial<GameUser>) => void;
}

const AUTH_PROVIDERS = {
  google: GoogleAuthProvider,
  twitter: TwitterAuthProvider,
  github: GithubAuthProvider
};

const AuthContext = createContext<AuthContextState>({
  user: null,
  loading: true,
  isAuthenticated: false,
  signInWithProvider: async () => {},
  signInAnonymously: () => Promise.resolve(),
  signOut: () => ({}),
  createUsername: async () => false,
  updateGameUser: () => ({})
});

interface Props {
  children: JSX.Element;
}

if (process.env.NODE_ENV === "development") {
  const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  try {
    connectAuthEmulator(getAuth(app), "http://localhost:9099", {
      disableWarnings: true
    });
    connectFirestoreEmulator(getFirestore(app), "localhost", 8080);
    connectDatabaseEmulator(getDatabase(app), "localhost", 9000);
  } catch (error) {
    console.log({error});
  }
}

export function AuthProvider({children}: Props) {
  const auth = useAuthProvider();
  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  return useContext(AuthContext);
};

function useAuthProvider(): AuthContextState {
  const [user, setUser] = useState<User | null>(null);
  const [gameUser, setGameUser] = useState<GameUser>();
  const [loading, setLoading] = useState(true);
  const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  const auth = getAuth(app);
  const {clear} = useTheme();

  useEffect(() => {
    initializeSiteMeasurement();
  }, []);

  const updateGameUser = (gameUserProps: Partial<GameUser>) => {
    setGameUser((prev) => prev && {...prev, ...gameUserProps});
  };

  const providerPending = useRef(false);
  const pendingLink = useRef<{
    email: string;
    credential: OAuthCredential;
  } | null>(null);
  const guestToSave = useRef<GameUser | undefined>(undefined);
  const activeIdentity = useRef<string | null>(null);
  const {t} = useTranslation();

  const handleUser = async (
    identity: User | null,
    login?: {guest?: GameUser}
  ) => {
    if (auth.currentUser?.uid !== identity?.uid) return;
    // The popup promise owns this transition, including the guest score import.
    if (!login && providerPending.current && identity && !identity.isAnonymous)
      return;
    if (!login && identity && activeIdentity.current === identity.uid) return;
    activeIdentity.current = identity?.uid ?? null;
    // Older clients cached a full Firestore profile in sessionStorage. Do
    // not hydrate a different account from that tab's stale cache.
    sessionStorage.removeItem("userKey");
    sessionStorage.removeItem("objUser");
    sessionStorage.removeItem("pending-credential");
    if (!identity) {
      setUser(null);
      setGameUser(undefined);
      setLoading(false);
      return;
    }

    if (identity.isAnonymous) {
      const username = localStorage.getItem("user") || identity.displayName;
      setUser(identity);
      setGameUser(username ? {username} : undefined);
      setLoading(false);
      return;
    }

    setLoading(true);
    setGameUser(undefined);
    setUser(null);
    try {
      const {profile, created} = await loadAccount(identity, login);
      if (auth.currentUser?.uid !== identity.uid) return;
      guestToSave.current = undefined;
      setGameUser(profile);
      setUser(identity);
      localStorage.setItem("user", profile.username);
      if (login) {
        if (created)
          trackEvent("sign_up", {
            action: "sign_up",
            playedAsAnonymous: Boolean(login.guest?.maxScores?.length)
          });
        if (profile.username)
          trackEvent("login", {action: "login", isAnonymously: false});
      }
    } catch {
      if (auth.currentUser?.uid !== identity.uid) return;
      activeIdentity.current = null;
      // The previous account must not remain visible under a new identity.
      setUser(null);
      setGameUser(undefined);
      void Swal.fire({
        title: t("Couldn't sign in. Please try again."),
        icon: "error",
        heightAuto: false
      });
    } finally {
      if (auth.currentUser?.uid === identity.uid) setLoading(false);
    }
  };

  const signInWithProvider = async (provider: AuthProviders = "google") => {
    if (providerPending.current) return;
    providerPending.current = true;
    if (user?.isAnonymous) guestToSave.current = gameUser;
    try {
      const response = await signInWithPopup(
        auth,
        new AUTH_PROVIDERS[provider]()
      );
      const link = pendingLink.current;
      pendingLink.current = null;
      if (
        link &&
        response.user.email === link.email &&
        !response.user.providerData.some(
          (p) => p.providerId === link.credential.providerId
        )
      ) {
        try {
          await linkWithCredential(response.user, link.credential);
        } catch {
          void Swal.fire({
            title: t("Could not link the two sign-in methods."),
            icon: "warning",
            heightAuto: false
          });
        }
      }
      await handleUser(response.user, {guest: guestToSave.current});
    } catch (err) {
      const error = err as AuthError;
      if (error.code === "auth/account-exists-with-different-credential") {
        const credential = AUTH_PROVIDERS[provider].credentialFromError(error);
        const email = error.customData?.email;
        if (email && credential) pendingLink.current = {email, credential};
        void Swal.fire({
          title: t("Sign in with your previous method to link the accounts."),
          heightAuto: false
        });
      } else if (
        error.code !== "auth/cancelled-popup-request" &&
        error.code !== "auth/popup-closed-by-user"
      ) {
        throw err;
      }
    } finally {
      providerPending.current = false;
    }
  };

  const signInAnonymously = async () => {
    if (providerPending.current) return;
    if (!auth.currentUser?.isAnonymous) {
      localStorage.removeItem("user");
      guestToSave.current = undefined;
    }
    await authSignInAnonymously(auth);
  };

  const signOut = async () => {
    pendingLink.current = null;
    guestToSave.current = undefined;
    if (auth.currentUser) await authSignOut(auth);
    clear();
    localStorage.removeItem("user");
    localStorage.removeItem("newStyle");
    localStorage.removeItem("feedbackGiven");
  };

  const createUsername = async (username: string, isAnonymously: boolean) => {
    const account = auth.currentUser;
    if (!account || account.isAnonymous !== isAnonymously) return false;
    if (!isAnonymously && (!gameUser?.key || account.uid !== user?.uid))
      return false;
    try {
      await updateProfile(account, {displayName: username});
      if (!isAnonymously && gameUser?.key)
        await updateUser(gameUser.key, {username});
      if (auth.currentUser?.uid !== account.uid) return false;
      setGameUser((prev) => ({...prev, username}));
      trackEvent("login", {action: "login", isAnonymously});
      localStorage.setItem("user", username);
      return true;
    } catch {
      return false;
    }
  };

  const isAuthenticated: boolean = !!(
    user?.uid &&
    gameUser?.username &&
    !loading
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, handleUser);

    return () => unsubscribe();
  }, []);

  return {
    user,
    gameUser,
    loading,
    isAuthenticated,
    signInWithProvider,
    signInAnonymously,
    signOut,
    createUsername,
    updateGameUser
  };
}
