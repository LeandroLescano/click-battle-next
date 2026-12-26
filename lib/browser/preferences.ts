type Preference = "theme" | "customColor" | "newStyle";

export function readPreference(key: Preference) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function setPreference(key: Preference, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // The current React state remains usable with browser storage disabled.
  }
}

export function clearOldProfileCache() {
  try {
    for (const key of ["userKey", "objUser", "pending-credential"])
      sessionStorage.removeItem(key);
  } catch {
    // Never consult an old profile to restore a Firebase session.
  }
  try {
    localStorage.removeItem("user");
    localStorage.removeItem("feedbackGiven");
  } catch {
    // Storage errors must not leave authentication stuck on the loading screen.
  }
}
