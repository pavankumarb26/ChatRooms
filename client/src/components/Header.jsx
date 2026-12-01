import { useEffect, useState } from "react";
import { FiShare2, FiClock, FiArrowLeft, FiUsers } from "react-icons/fi";

const AVAILABILITY_TEXT = {
  "1d": "1 Day",
  "10d": "10 Days",
  "30d": "30 Days",
  permanent: "Permanent",
};

function formatRemainingExpiry(availability, expiresAt, nowMs) {
  if (expiresAt) {
    const diffMs = new Date(expiresAt).getTime() - nowMs;
    const label = AVAILABILITY_TEXT[availability] || "Timed";
    if (diffMs <= 0) return `${label} · Expired`;

    const totalMinutes = Math.floor(diffMs / 60_000);
    const totalHours = Math.floor(diffMs / 3_600_000);
    const totalDays = Math.floor(diffMs / 86_400_000);

    if (totalDays >= 1) {
      return `${label} · Expires in ${totalDays} ${totalDays === 1 ? "day" : "days"}`;
    }
    if (totalHours >= 1) {
      return `${label} · Expires in ${totalHours} ${totalHours === 1 ? "hour" : "hours"}`;
    }
    const mins = Math.max(1, totalMinutes);
    return `${label} · Expires in ${mins} ${mins === 1 ? "minute" : "minutes"}`;
  }

  if (availability === "permanent") {
    return "Permanent · Never expires";
  }

  if (availability && AVAILABILITY_TEXT[availability]) {
    return AVAILABILITY_TEXT[availability];
  }

  return "Active Room";
}

export default function Header({
  room,
  users = [],
  onLeave,
  availability = null,
  expiresAt = null,
  onOpenShare,
}) {
  const count = Array.isArray(users) ? users.length : 0;
  const [showUsers, setShowUsers] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const expiryBadge = formatRemainingExpiry(availability, expiresAt, nowMs);

  return (
    <div className="relative bg-white/90 border-b border-slate-200/80 shadow-sm px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2 z-50 backdrop-blur-md">
      <button
        type="button"
        onClick={onLeave}
        className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-950 transition-colors font-semibold bg-slate-100 hover:bg-slate-200/70 border border-slate-200/70 px-3 py-1.5 rounded-lg"
      >
        <FiArrowLeft className="h-3.5 w-3.5" />
        Leave
      </button>

      <div className="flex flex-col items-center relative">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
            Room: <span className="text-indigo-600 font-extrabold">{room}</span>
          </h2>
          <span
            className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600"
            title={expiresAt ? `Expires ${new Date(expiresAt).toLocaleString()}` : expiryBadge}
          >
            <FiClock className="h-2.5 w-2.5 text-indigo-500" />
            {expiryBadge}
          </span>
        </div>

        <div
          onClick={() => setShowUsers(!showUsers)}
          onMouseEnter={() => setShowUsers(true)}
          onMouseLeave={() => setShowUsers(false)}
          className="flex items-center gap-1.5 mt-1 cursor-pointer select-none bg-slate-100 hover:bg-slate-200 px-2.5 py-0.5 rounded-full border border-slate-200/60 transition-colors relative"
        >
          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
          <FiUsers className="h-3 w-3 text-slate-500" />
          <span className="text-[10px] text-slate-600 font-bold tracking-wide">
            <span className="font-extrabold text-indigo-600">{count}</span> ONLINE
          </span>

          {showUsers && count > 0 && (
            <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-2 z-50">
              <div className="px-3 py-1 border-b border-slate-100 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                Active Members
              </div>
              <ul className="max-h-40 overflow-y-auto mt-1">
                {users.map((u, i) => (
                  <li
                    key={u.tabId || i}
                    className="px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
                    <span className="truncate">{u.name}</span>
                    <span className="text-[9px] text-slate-400 ml-auto">#{u.tabId}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {onOpenShare && (
          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 transition"
          >
            <FiShare2 className="h-3.5 w-3.5" />
            <span>Share Link</span>
          </button>
        )}
      </div>
    </div>
  );
}
