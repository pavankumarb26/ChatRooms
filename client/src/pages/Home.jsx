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
      <div className="w-full max-w-lg rounded-3xl border border-slate-200/80 bg-white/85 p-7 sm:p-8 text-center shadow-2xl shadow-slate-200/50 backdrop-blur-xl relative overflow-hidden">
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-violet-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="mb-7 relative z-10">
          <div className="w-14 h-14 bg-gradient-to-tr from-indigo-600 to-violet-600 rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl text-white shadow-lg shadow-indigo-500/20">
            <FiMessageCircle />
          </div>
          <h1 className="text-sm font-sm tracking-tight text-slate-900 ">
            you can upload files also...
          </h1>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Student Collaboration Rooms
          </h1>
          <p className="text-slate-500 text-sm mt-2 font-medium max-w-sm mx-auto">
            Share lab questions, code snippets, and PDFs across lab computers in seconds.
          </p>
        </div>

        <div className="flex flex-col gap-3.5 relative z-10">
          <button
            type="button"
            onClick={() => setPage("create")}
            className="group w-full flex justify-between items-center p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white hover:border-indigo-500/60 hover:bg-indigo-50/30 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 text-left"
          >
            <div>
              <h3 className="font-bold text-slate-800 group-hover:text-indigo-700 transition-colors">
                Create Study Room
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                Choose 1-day, 10-day, 30-day, or permanent availability
              </p>
            </div>
            <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-all">
              <FiPlus />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPage("join")}
            className="group w-full flex justify-between items-center p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white hover:border-violet-500/60 hover:bg-violet-50/30 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 text-left"
          >
            <div>
              <h3 className="font-bold text-slate-800 group-hover:text-violet-700 transition-colors">
                Join Existing Room
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                Enter your room password to collaborate in real time
              </p>
            </div>
            <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center group-hover:bg-violet-600 group-hover:text-white transition-all">
              <FiArrowRight />
            </span>
          </button>
        </div>

        <div className="mt-7 grid grid-cols-3 gap-2 border-t border-slate-100 pt-5 text-[11px] font-medium text-slate-500 relative z-10">
          <div className="flex flex-col items-center gap-1">
            <FiCode className="h-4 w-4 text-indigo-600" />
            <span>1-Click Code Copy</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <FiFileText className="h-4 w-4 text-rose-500" />
            <span>PDF Previews</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <FiLink className="h-4 w-4 text-emerald-600" />
            <span>Short Lab Links</span>
          </div>
        </div>
      </div>
    </div>
  );
}
