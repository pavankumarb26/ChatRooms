import { useState } from "react";
import socket, { parseRoomJoined } from "../socket";
import { FiArrowLeft } from "react-icons/fi";

export default function JoinRoom({ onRoomJoined, onBack }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Your name and room password are required.");
      return;
    }

    setError("");
    setJoining(true);
    const displayName = username.trim();

    socket.off("room-joined");
    socket.off("error-message");

    socket.once("room-joined", (payload) => {
      setJoining(false);
      const parsed = parseRoomJoined(payload);
      onRoomJoined({
        roomId: parsed.roomId,
        availability: parsed.availability,
        expiresAt: parsed.expiresAt,
        messages: parsed.messages,
        name: displayName,
      });
    });
    socket.once("error-message", (msg) => {
      setJoining(false);
      setError(msg);
    });

    socket.emit("join-room", { password: password.trim(), name: displayName });
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:py-12">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-3xl dark:rounded-2xl border border-slate-200/80 dark:border-[#383838] bg-white/85 dark:bg-[#171717] p-7 shadow-2xl shadow-slate-200/40 dark:shadow-none backdrop-blur-xl"
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-[#A0A0A0] hover:text-slate-900 dark:hover:text-[#ECECEC] transition-colors mb-5 font-medium bg-slate-100/80 dark:bg-[#2F2F2F] px-2.5 py-1 rounded-lg border border-slate-200/80 dark:border-[#383838]"
        >
          <FiArrowLeft /> Back
        </button>

        <div className="text-center mb-6">
          <div className="w-11 h-11 bg-gradient-to-tr from-indigo-600 to-violet-600 dark:bg-none dark:bg-[#2F2F2F] dark:border dark:border-[#383838] text-white dark:text-[#10A37F] flex items-center justify-center rounded-xl mx-auto mb-3 text-xl font-semibold">
            →
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-[#ECECEC] tracking-tight">
            Join Study Room
          </h2>
          <p className="text-slate-500 dark:text-[#A0A0A0] text-xs mt-1">
            Access an existing private room with its password
          </p>
        </div>

        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs rounded-xl p-3 mb-4 text-center font-medium">
            {error}
          </div>
        )}

        <div className="mb-4">
          <label className="text-xs font-medium text-slate-600 dark:text-[#A0A0A0] block mb-1.5">
            Your Name
          </label>
          <input
            className="w-full px-3.5 py-2.5 bg-slate-50/70 dark:bg-[#2F2F2F] border border-slate-200 dark:border-[#383838] text-slate-900 dark:text-[#ECECEC] rounded-xl text-sm focus:outline-none focus:border-indigo-500 dark:focus:border-[#10A37F] transition placeholder-slate-400 dark:placeholder-[#A0A0A0]"
            placeholder="e.g. Edoo okati ichey"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>

        <div className="mb-5">
          <label className="text-xs font-medium text-slate-600 dark:text-[#A0A0A0] block mb-1.5">
            Room Password Code
          </label>
          <input
            type="password"
            className="w-full px-3.5 py-2.5 bg-slate-50/70 dark:bg-[#2F2F2F] border border-slate-200 dark:border-[#383838] text-slate-900 dark:text-[#ECECEC] rounded-xl text-sm focus:outline-none focus:border-indigo-500 dark:focus:border-[#10A37F] transition placeholder-slate-400 dark:placeholder-[#A0A0A0]"
            placeholder="Enter the room password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button
          type="submit"
          disabled={joining}
          className="w-full bg-indigo-600 hover:bg-indigo-700 dark:bg-[#10A37F] dark:hover:bg-[#0D8A6B] disabled:opacity-60 text-white p-3 font-semibold rounded-xl mt-2 transition-colors flex items-center justify-center text-sm"
        >
          {joining ? "Joining..." : "Join Room"}
        </button>
      </form>
    </div>
  );
}
