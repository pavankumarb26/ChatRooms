import { useState } from "react";
import CreateRoom from "../components/CreateRoom";
import JoinRoom from "../components/JoinRoom";
import {
  FiMessageCircle,
  FiPlus,
  FiArrowRight,
  FiFileText,
  FiCode,
  FiLink,
} from "react-icons/fi";

export default function Home({ onRoomJoined }) {
  const [page, setPage] = useState("");

  const goHome = () => setPage("");

  if (page === "create") {
    return <CreateRoom onRoomJoined={onRoomJoined} onBack={goHome} />;
  }

  if (page === "join") {
    return <JoinRoom onRoomJoined={onRoomJoined} onBack={goHome} />;
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:py-12 overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl dark:rounded-2xl border border-slate-200/80 dark:border-[#383838] bg-white/85 dark:bg-[#171717] p-7 sm:p-8 text-center shadow-2xl shadow-slate-200/50 dark:shadow-none backdrop-blur-xl relative overflow-hidden">
        <div className="mb-7 relative z-10">
          <div className="w-12 h-12 bg-gradient-to-tr from-indigo-600 to-violet-600 dark:bg-none dark:bg-[#2F2F2F] dark:border dark:border-[#383838] rounded-2xl flex items-center justify-center mx-auto mb-4 text-xl text-white dark:text-[#10A37F]">
            <FiMessageCircle />
          </div>
          <div className="w-full overflow-hidden flex justify-center">
  <h1 className="text-xs font-medium tracking-wide text-slate-500 dark:text-[#8B949E] animate-slide-center whitespace-nowrap">
    🌙 Bright screens attract teachers. Stay dark, stay smart. 😎
  </h1>
</div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-[#ECECEC]">
            Student Collaboration Rooms
          </h1>
          <p className="text-slate-500 dark:text-[#A0A0A0] text-sm mt-2 max-w-sm mx-auto leading-relaxed">
            Share notes, code snippets, and PDFs across lab computers in seconds.
          </p>
        </div>

        <div className="flex flex-col gap-3 relative z-10">
          <button
            type="button"
            onClick={() => setPage("create")}
            className="group w-full flex justify-between items-center p-4 rounded-2xl dark:rounded-xl border border-slate-200 dark:border-[#383838] bg-white dark:bg-[#2F2F2F] hover:border-indigo-500/60 dark:hover:border-[#10A37F]/60 hover:bg-indigo-50/30 dark:hover:bg-[#3A3A3A] transition-colors text-left"
          >
            <div>
              <h3 className="font-semibold text-slate-800 dark:text-[#ECECEC] group-hover:text-indigo-700 dark:group-hover:text-[#10A37F] transition-colors">
                Create Study Room
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#A0A0A0] mt-0.5">
                Choose 1-day, 10-day, 30-day, or permanent availability
              </p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#181818] dark:border dark:border-[#383838] text-slate-600 dark:text-[#A0A0A0] flex items-center justify-center group-hover:bg-indigo-600 dark:group-hover:bg-[#10A37F] group-hover:text-white transition-colors">
              <FiPlus />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPage("join")}
            className="group w-full flex justify-between items-center p-4 rounded-2xl dark:rounded-xl border border-slate-200 dark:border-[#383838] bg-white dark:bg-[#2F2F2F] hover:border-violet-500/60 dark:hover:border-[#10A37F]/60 hover:bg-violet-50/30 dark:hover:bg-[#3A3A3A] transition-colors text-left"
          >
            <div>
              <h3 className="font-semibold text-slate-800 dark:text-[#ECECEC] group-hover:text-violet-700 dark:group-hover:text-[#10A37F] transition-colors">
                Join Existing Room
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#A0A0A0] mt-0.5">
                Enter your room password to collaborate in real time
              </p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#181818] dark:border dark:border-[#383838] text-slate-600 dark:text-[#A0A0A0] flex items-center justify-center group-hover:bg-violet-600 dark:group-hover:bg-[#10A37F] group-hover:text-white transition-colors">
              <FiArrowRight />
            </span>
          </button>
        </div>

        <div className="mt-7 grid grid-cols-3 gap-2 border-t border-slate-100 dark:border-[#383838] pt-5 text-[11px] font-medium text-slate-500 dark:text-[#A0A0A0] relative z-10">
          <div className="flex flex-col items-center gap-1">
            <FiCode className="h-4 w-4 text-indigo-600 dark:text-[#10A37F]" />
            <span>1-Click Code Copy</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <FiFileText className="h-4 w-4 text-rose-500 dark:text-[#A0A0A0]" />
            <span>PDF Previews</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <FiLink className="h-4 w-4 text-emerald-600 dark:text-[#10A37F]" />
            <span>Short Lab Links</span>
          </div>
        </div>
      </div>
    </div>
  );
}
