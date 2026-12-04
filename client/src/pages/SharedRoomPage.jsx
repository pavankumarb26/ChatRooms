import { useEffect, useMemo, useState } from "react";
import {
  FiLock,
  FiSearch,
  FiClock,
  FiAlertTriangle,
  FiArrowLeft,
  FiBookmark,
} from "react-icons/fi";
import { API_BASE } from "../apiBase.js";
import MessageList from "../components/MessageList.jsx";
import PdfPreviewModal from "../components/PdfPreviewModal.jsx";
import { ToastContainer } from "../components/Toast.jsx";
import { useToast } from "../utils/useToast.js";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "code", label: "Code" },
  { id: "files", label: "Files & PDFs" },
];

export default function SharedRoomPage({ code, onGoHome }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [roomData, setRoomData] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [previewFile, setPreviewFile] = useState(null);
  const { toasts, showToast, dismiss } = useToast();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`${API_BASE}/api/share/${encodeURIComponent(code)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "This sharing link is unavailable.");
        }
        if (!cancelled) setRoomData(data.room);
      } catch (err) {
        if (!cancelled) setError(err.message || "Could not load shared room.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [code]);

  const messages = useMemo(() => roomData?.messages || [], [roomData]);

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.isPinned),
    [messages]
  );

  const filteredMessages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messages.filter((m) => {
      if (filter === "code" && !String(m.message || "").includes("```")) return false;
      if (filter === "files" && m.kind !== "file") return false;
      if (!q) return true;
      const textMatch = String(m.message || "").toLowerCase().includes(q);
      const nameMatch = String(m.name || "").toLowerCase().includes(q);
      const fileMatch = String(m.document?.fileName || "").toLowerCase().includes(q);
      return textMatch || nameMatch || fileMatch;
    });
  }, [messages, search, filter]);

  const fileUrlBuilder = (fileId, fileName) => {
    const c = encodeURIComponent(code);
    const id = encodeURIComponent(fileId);
    const name = encodeURIComponent(fileName || "file");
    return {
      previewUrl: `${API_BASE}/api/share/${c}/files/${id}?inline=1`,
      downloadUrl: `${API_BASE}/api/share/${c}/files/${id}?original=${name}`,
    };
  };

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-16">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600 dark:border-[#383838] dark:border-t-[#10A37F]" />
        <p className="mt-4 text-sm font-medium text-slate-600 dark:text-[#A0A0A0]">
          Loading shared study room...
        </p>
      </div>
    );
  }

  if (error || !roomData) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-3xl dark:rounded-2xl border border-rose-200 dark:border-[#383838] bg-white dark:bg-[#171717] p-8 text-center shadow-xl dark:shadow-none">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
            <FiAlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-[#ECECEC]">
            Link Unavailable
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-[#A0A0A0]">{error}</p>
          <button
            type="button"
            onClick={onGoHome}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 dark:bg-[#10A37F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 dark:hover:bg-[#0D8A6B] transition"
          >
            <FiArrowLeft className="h-4 w-4" />
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col px-3 py-4 sm:px-4 lg:px-6">
      <div className="mx-auto flex w-full max-w-4xl min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-[#383838] bg-white dark:bg-[#181818] shadow-xl dark:shadow-none">
          {/* Read-only Header */}
          <div className="border-b border-slate-200 dark:border-[#383838] bg-slate-50/90 dark:bg-[#171717] px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onGoHome}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#383838] bg-white dark:bg-[#2F2F2F] px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-[#ECECEC] hover:bg-slate-100 dark:hover:bg-[#3A3A3A] transition"
                >
                  <FiArrowLeft className="h-3.5 w-3.5" />
                  Home
                </button>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-[#ECECEC]">
                      Shared Lab Room
                    </h1>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 dark:bg-[#2F2F2F] dark:border dark:border-[#383838] px-2 py-0.5 text-[10px] font-medium uppercase text-slate-700 dark:text-[#10A37F]">
                      <FiLock className="h-2.5 w-2.5" />
                      Read-Only
                    </span>
                  </div>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-[#A0A0A0]">
                    <span className="inline-flex items-center gap-1">
                      <FiClock className="h-3 w-3" />
                      Link expires {new Date(roomData.linkExpiresAt).toLocaleString()}
                    </span>
                    {roomData.roomExpiresAt ? (
                      <span>
                        · Room expires {new Date(roomData.roomExpiresAt).toLocaleDateString()}
                      </span>
                    ) : (
                      <span>· Permanent Room</span>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 dark:text-[#A0A0A0]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search messages, code, or filenames..."
                  className="w-full rounded-xl border border-slate-200 dark:border-[#383838] bg-white dark:bg-[#2F2F2F] pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-[#ECECEC] placeholder-slate-400 dark:placeholder-[#A0A0A0] focus:border-indigo-500 dark:focus:border-[#10A37F] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      filter === f.id
                        ? "bg-indigo-600 dark:bg-[#10A37F] text-white"
                        : "bg-white dark:bg-[#2F2F2F] border border-slate-200 dark:border-[#383838] text-slate-600 dark:text-[#A0A0A0] hover:bg-slate-100 dark:hover:bg-[#3A3A3A]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pinned Summary */}
            {pinnedMessages.length > 0 && (
              <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-indigo-200 dark:border-[#383838] bg-indigo-50/70 dark:bg-[#2F2F2F] px-3 py-1.5 text-xs text-indigo-900 dark:text-[#ECECEC]">
                <FiBookmark className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-[#10A37F]" />
                <span className="font-medium shrink-0">
                  {pinnedMessages.length} Pinned:
                </span>
                <span className="truncate dark:text-[#A0A0A0]">
                  {pinnedMessages[0].message}
                </span>
              </div>
            )}
          </div>

          {/* Read-only Content */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/40 dark:bg-[#181818] px-2 py-3 sm:px-4">
            <MessageList
              messages={filteredMessages}
              apiBase={API_BASE}
              readOnly={true}
              fileUrlBuilder={fileUrlBuilder}
              onPreviewPdf={setPreviewFile}
              onNotify={showToast}
              autoScroll={false}
            />
          </div>
        </div>
      </div>

      <PdfPreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onNotify={showToast}
      />
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
