import { useState } from "react";
import socket, { parseRoomJoined } from "../socket";
import { FiArrowLeft, FiClock } from "react-icons/fi";

const AVAILABILITY_OPTIONS = [
  { value: "1d", label: "1 Day", hint: "Quick lab session" },
  { value: "10d", label: "10 Days", hint: "Short project" },
  { value: "30d", label: "30 Days", hint: "Full unit / month" },
  { value: "permanent", label: "Permanent", hint: "Never auto-deleted" },
];

export default function CreateRoom({ onRoomJoined, onBack }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [availability, setAvailability] = useState("1d");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Your name and room password are required.");
      return;
    }

    setStatus("Creating room...");
    setError("");

    const displayName = username.trim();

    socket.off("room-created");
    socket.off("error-message");

    const onCreated = (roomId) => {
      socket.off("error-message", onErr);
      setStatus("Joining room...");

      const onJoinErr = (msg) => {
        socket.off("error-message", onJoinErr);
        setError(msg || "Could not join the room");
        setStatus("");
      };

      socket.once("error-message", onJoinErr);
      socket.emit("join-room", { password: roomId, name: displayName });
      socket.once("room-joined", (payload) => {
        socket.off("error-message", onJoinErr);
        const parsed = parseRoomJoined(payload);
        onRoomJoined({
          roomId: parsed.roomId,
          availability: parsed.availability,
          expiresAt: parsed.expiresAt,
          messages: parsed.messages,
          name: displayName,
        });
      });
    };

    const onErr = (msg) => {
      setError(msg);
      setStatus("");
    };

    socket.once("room-created", onCreated);
    socket.once("error-message", onErr);

    socket.emit("create-room", {
      password: password.trim(),
      availability,
      ownerName: displayName,
    });
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:py-10 overflow-y-auto">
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
            +
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-[#ECECEC] tracking-tight">
            Create Study Room
          </h2>
          <p className="text-slate-500 dark:text-[#A0A0A0] text-xs mt-1">
            Set up a private workspace for notes, code, and PDFs
          </p>
        </div>

        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs rounded-xl p-3 mb-4 text-center font-medium">
            {error}
          </div>
        )}
        {status && (
          <div className="bg-indigo-500/10 dark:bg-[#10A37F]/10 border border-indigo-500/20 dark:border-[#10A37F]/30 text-indigo-600 dark:text-[#10A37F] text-xs rounded-xl p-3 mb-4 text-center animate-pulse font-medium">
            {status}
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

        <div className="mb-4">
          <label className="text-xs font-medium text-slate-600 dark:text-[#A0A0A0] block mb-1.5">
            Room Code / Password
          </label>
          <input
            type="text"
            className="w-full px-3.5 py-2.5 bg-slate-50/70 dark:bg-[#2F2F2F] border border-slate-200 dark:border-[#383838] text-slate-900 dark:text-[#ECECEC] rounded-xl text-sm focus:outline-none focus:border-indigo-500 dark:focus:border-[#10A37F] transition placeholder-slate-400 dark:placeholder-[#A0A0A0]"
            placeholder="e.g. Shhh... it's a secret"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="text-[11px] text-slate-400 dark:text-[#A0A0A0] mt-1">
            Share this code with teammates, or generate a read-only link inside.
          </p>
        </div>

        <div className="mb-5">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-[#A0A0A0] mb-2">
            <FiClock className="h-3.5 w-3.5 text-indigo-600 dark:text-[#10A37F]" />
            Chat Availability
          </label>
          <div className="grid grid-cols-2 gap-2">
            {AVAILABILITY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setAvailability(opt.value)}
                className={`rounded-xl border p-2.5 text-left transition ${availability === opt.value
                    ? "border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-500/20 dark:border-[#10A37F] dark:bg-[#10A37F]/15 dark:ring-0"
                    : "border-slate-200 bg-white hover:bg-slate-50 dark:border-[#383838] dark:bg-[#181818] dark:hover:bg-[#2F2F2F]"
                  }`}
              >
                <div
                  className={`text-xs font-semibold ${availability === opt.value
                      ? "text-indigo-700 dark:text-[#10A37F]"
                      : "text-slate-800 dark:text-[#ECECEC]"
                    }`}
                >
                  {opt.label}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#A0A0A0] mt-0.5">
                  {opt.hint}
                </div>
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={Boolean(status)}
          className="w-full bg-indigo-600 hover:bg-indigo-700 dark:bg-[#10A37F] dark:hover:bg-[#0D8A6B] disabled:opacity-60 text-white p-3 font-semibold rounded-xl transition-colors flex items-center justify-center text-sm"
        >
          {status || "Create Room"}
        </button>
      </form>
    </div>
  );
}
