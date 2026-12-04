import ThemeSwitcher from "./ThemeSwitcher.jsx";

export default function AppLayout({ children }) {
  const year = new Date().getFullYear();

  return (
    <div className="flex h-screen flex-col bg-gradient-to-tr from-slate-50 via-slate-50 to-indigo-50/40 dark:bg-none dark:bg-[#181818] text-slate-800 dark:text-[#ECECEC] antialiased font-sans overflow-hidden">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-[#383838] bg-white/85 dark:bg-[#171717] backdrop-blur-md shrink-0">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-600 dark:bg-none dark:bg-[#2F2F2F] dark:border dark:border-[#383838] text-xs font-semibold text-white dark:text-[#10A37F]"
              aria-hidden
            >
              CR
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-[#ECECEC]">
                ChatRooms
              </p>
              
              <p className="hidden text-[11px] text-slate-500 dark:text-[#A0A0A0] sm:block">
                Student Lab Collaboration · Code & PDFs
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeSwitcher compact />
            <span className="hidden sm:inline-block rounded-full bg-indigo-50 dark:bg-[#2F2F2F] border border-indigo-100 dark:border-[#383838] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-indigo-600 dark:text-[#10A37F]">
              Lab Edition
            </span>
          </div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</main>

      <footer className="border-t border-slate-200/60 dark:border-[#383838] bg-slate-50/50 dark:bg-[#171717] py-2.5 text-center text-[11px] text-slate-400 dark:text-[#A0A0A0] shrink-0">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <p>
            © {year} ChatRooms · Real-time study workspaces & read-only lab sharing
          </p>
        </div>
      </footer>
    </div>
  );
}
