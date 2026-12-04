import { FiSun, FiTerminal } from "react-icons/fi";
import { useTheme } from "../utils/useTheme";

export default function ThemeSwitcher({ compact = false }) {
  const { theme, setTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <div
      className={`inline-flex items-center rounded-xl border p-0.5 transition-colors ${
        isDark
          ? "border-[#383838] bg-[#171717]"
          : "border-slate-200 bg-slate-100"
      }`}
      role="group"
      aria-label="Theme switcher"
    >
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-pressed={isDark}
        title="Dark Terminal theme"
        className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors ${
          compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
        } ${
          isDark
            ? "bg-[#2F2F2F] text-[#ECECEC] border border-[#424242]"
            : "text-slate-500 hover:text-slate-800 border border-transparent"
        }`}
      >
        <FiTerminal className={`h-3.5 w-3.5 shrink-0 ${isDark ? "text-[#10A37F]" : ""}`} />
        <span>{compact ? "Dark" : "Dark Terminal"}</span>
      </button>

      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-pressed={!isDark}
        title="Light theme"
        className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors ${
          compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
        } ${
          !isDark
            ? "bg-white text-slate-900 border border-slate-200 shadow-sm"
            : "text-[#A0A0A0] hover:text-[#ECECEC] border border-transparent"
        }`}
      >
        <FiSun className="h-3.5 w-3.5 shrink-0" />
        <span>Light</span>
      </button>
    </div>
  );
}
