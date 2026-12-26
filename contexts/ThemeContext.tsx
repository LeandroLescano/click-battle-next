"use client";

import {useState, useContext, createContext, useEffect, memo} from "react";

import {readPreference, setPreference} from "lib/browser/preferences";
import {customPalette, DEFAULT_COLOR, normalizeColor} from "lib/theme";

export type Theme = "blue" | "pink" | "custom";

interface ThemeContextState {
  theme: Theme;
  customColor: string;
  clear: VoidFunction;
  changeTheme: (theme: Theme) => void;
  changeCustomColor: (color: string) => void;
}

const ThemeContext = createContext<ThemeContextState>({
  theme: "blue",
  customColor: DEFAULT_COLOR,
  clear: () => {},
  changeTheme: () => {},
  changeCustomColor: () => {}
});

export const ThemeProvider = memo(({children}: {children: JSX.Element}) => {
  const [theme, setTheme] = useState<Theme>("blue");
  const [customColor, setCustomColor] = useState(DEFAULT_COLOR);

  useEffect(() => {
    const stored = readPreference("theme");
    if (stored === "pink" || stored === "custom") setTheme(stored);
    setCustomColor(normalizeColor(readPreference("customColor")));
  }, []);

  // Headless UI portals also inherit the body palette. Only touch the tokens
  // we own so a color change cannot remove unrelated styles or scroll locks.
  useEffect(() => {
    const body = document.body;
    const name = "theme-" + theme;
    const entries = theme === "custom" ? customPalette(customColor) : [];
    body.classList.add(name);
    for (const [key, value] of entries) body.style.setProperty(key, value);
    return () => {
      body.classList.remove(name);
      for (const [key] of entries) body.style.removeProperty(key);
    };
  }, [theme, customColor]);

  function changeTheme(next: Theme) {
    setTheme(next);
    setPreference("theme", next);
  }

  function changeCustomColor(value: string) {
    const next = normalizeColor(value);
    setCustomColor(next);
    setPreference("customColor", next);
  }

  function clear() {
    setTheme("blue");
    setCustomColor(DEFAULT_COLOR);
    setPreference("customColor", null);
    setPreference("theme", null);
  }

  return (
    <ThemeContext.Provider
      value={{theme, customColor, clear, changeTheme, changeCustomColor}}
    >
      <div className="theme-provider transition-all">{children}</div>
    </ThemeContext.Provider>
  );
});

ThemeProvider.displayName = "ThemeProvider";

export const useTheme = () => useContext(ThemeContext);
