import { createContext, useContext } from "react";

export const THEME_STORAGE_KEY = "chatrooms_theme";

export const ThemeContext = createContext({
  theme: "dark",
  setTheme: () => {},
  toggleTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}
