import { useEffect, useMemo, useState } from "react";
import {
  FiSearch,
  FiBookmark,
  FiBookOpen,
  FiZap,
  FiFolder,
  FiCopy,
  FiShare2,
  FiClock,
  FiArrowLeft,
  FiUsers,
  FiSliders,
} from "react-icons/fi";
import socket, { parseRoomJoined } from "../socket";
import { API_BASE } from "../apiBase.js";
import ChatInput from "./ChatInput";
import MessageList from "./MessageList";
import Hide from "./Hide";
import ThemeSwitcher from "./ThemeSwitcher";
import PdfPreviewModal from "./PdfPreviewModal";
import ShareLinkModal from "./ShareLinkModal";
import { ToastContainer } from "./Toast";
import { useToast } from "../utils/useToast";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "code", label: "Code" },
  { id: "files", label: "Files & PDFs" },
];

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

  if (availability === "permanent") return "Permanent · Never expires";
  if (availability && AVAILABILITY_TEXT[availability]) return AVAILABILITY_TEXT[availability];
  return "Active Room";
}

const playNotificationSound = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880.0, ctx.currentTime);
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    /* ignore */
  }
};

export default function Chat({
  room,
  name,
  availability = null,
  expiresAt = null,
  onLeave,
  initialMessages = [],
}) {
  const [messages, setMessages] = useState(() =>
    initialMessages.map((m) => ({ ...m, isOwn: m.name === name }))
  );
  const [roomMeta, setRoomMeta] = useState({ availability, expiresAt });
  const [feedback, setFeedback] = useState("");
  const [users, setUsers] = useState([]);
  const [showUsers, setShowUsers] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [connection, setConnection] = useState(() =>
    socket.connected ? "connected" : "connecting"
  );
  const [banner, setBanner] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [previewFile, setPreviewFile] = useState(null);
  const [shareOpen, setShareOpen] = useState(false);
  const { toasts, showToast, dismiss } = useToast();

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!room) return;
    let cancelled = false;
    fetch(`${API_BASE}/api/rooms/${encodeURIComponent(room)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok && data.room) {
          setRoomMeta({
            availability: data.room.availability,
            expiresAt: data.room.expiresAt,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [room]);

  useEffect(() => {
    if (!room || !name) return;
    const rejoin = () => {
      socket.emit("join-room", { password: room, name });
    };
    if (socket.connected) rejoin();
    socket.on("connect", rejoin);
    return () => socket.off("connect", rejoin);
  }, [room, name]);

  useEffect(() => {
    if (!room) return;
    const handleUnload = () => {
      socket.emit("leave-room", { password: room });
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => {
      window.removeEventListener("beforeunload", handleUnload);
      socket.emit("leave-room", { password: room });
    };
  }, [room]);

  useEffect(() => {
    const onConnect = () => setConnection("connected");
    const onDisconnect = (reason) => {
      if (reason === "io client disconnect") setConnection("disconnected");
      else setConnection("reconnecting");
    };
    const onConnectError = () => setConnection("disconnected");
    const onReconnectAttempt = () => setConnection("reconnecting");
    const onReconnectFailed = () => setConnection("disconnected");

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.io.on("reconnect_attempt", onReconnectAttempt);
    socket.io.on("reconnect", onConnect);
    socket.io.on("reconnect_failed", onReconnectFailed);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.io.off("reconnect_attempt", onReconnectAttempt);
      socket.io.off("reconnect", onConnect);
      socket.io.off("reconnect_failed", onReconnectFailed);
    };
  }, []);

  useEffect(() => {
    if (!room || !name) return;

    const onRoomJoinedSync = (payload) => {
      const parsed = parseRoomJoined(payload);
      if (String(parsed.roomId) !== String(room)) return;
      if (parsed.availability !== null || parsed.expiresAt !== null) {
        setRoomMeta({
          availability: parsed.availability,
          expiresAt: parsed.expiresAt,
        });
      }
      setMessages(
        (parsed.messages || []).map((m) => ({
          ...m,
          isOwn: m.name === name,
        }))
      );
    };

    const onChatMessage = (data) => {
      setMessages((prev) => [
        ...prev,
        { ...data, isOwn: data.name === name },
      ]);
      setFeedback("");
      if (data.name !== name) playNotificationSound();
    };

    const onMessageUpdated = ({ messageId, isPinned, pinnedBy, pinnedAt }) => {
      setMessages((prev) =>
        prev.map((m) =>
          String(m._id) === String(messageId)
            ? { ...m, isPinned, pinnedBy, pinnedAt }
            : m
        )
      );
    };

    const onFeedback = ({ feedback: fb }) => setFeedback(fb);

    const onDeleted = ({ messageId }) => {
      setMessages((prev) =>
        prev.filter((m) => String(m._id) !== String(messageId))
      );
    };

    const onDeleteFailed = (msg) => {
      showToast(msg || "Could not delete message", "error");
    };

    const onActiveUsers = (usersList) => {
      setUsers(Array.isArray(usersList) ? usersList : []);
    };

    socket.on("room-joined", onRoomJoinedSync);
    socket.on("chat-message", onChatMessage);
    socket.on("message-updated", onMessageUpdated);
    socket.on("feedback", onFeedback);
    socket.on("message-deleted", onDeleted);
    socket.on("delete-failed", onDeleteFailed);
    socket.on("active-users", onActiveUsers);

    socket.emit("request-active-users", { password: room });

    return () => {
      socket.off("room-joined", onRoomJoinedSync);
      socket.off("chat-message", onChatMessage);
      socket.off("message-updated", onMessageUpdated);
      socket.off("feedback", onFeedback);
      socket.off("message-deleted", onDeleted);
      socket.off("delete-failed", onDeleteFailed);
      socket.off("active-users", onActiveUsers);
    };
  }, [name, room, showToast]);

  useEffect(() => {
    if (!room || connection !== "connected") return;
    socket.emit("request-active-users", { password: room });
  }, [connection, room]);

  const sendMessage = (msg) => {
    if (!msg.trim()) return;
    if (!socket.connected) {
      setBanner("Not connected — wait for the connection to recover.");
      window.setTimeout(() => setBanner(null), 4000);
      return;
    }
    socket.emit("message", {
      password: room,
      message: msg,
    });
  };

  const deleteMessage = (messageId) => {
    if (!messageId) return;
    if (!window.confirm("Delete this message?")) return;
    socket.emit("delete-message", { password: room, messageId });
  };

  const togglePin = (messageId) => {
    if (!messageId) return;
    socket.emit("toggle-pin", { password: room, messageId });
  };

  const sendFeedback = (fb) => {
    socket.emit("feedback", { password: room, feedback: fb });
  };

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

  const expiryBadge = formatRemainingExpiry(
    roomMeta.availability,
    roomMeta.expiresAt,
    nowMs
  );
  const onlineCount = Array.isArray(users) ? users.length : 0;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden p-2 sm:p-3 lg:p-3.5">
      {/* MOBILE COMPACT TOP BAR (< 1024px) */}
      <div className="mb-2 shrink-0 rounded-xl border border-slate-200/80 dark:border-[#383838] bg-white/90 dark:bg-[#171717] px-3 py-2 shadow-sm dark:shadow-none lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#2F2F2F] dark:border dark:border-[#383838] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-[#ECECEC]"
            >
              <FiArrowLeft className="h-3.5 w-3.5" />
              Leave
            </button>
            <span className="truncate text-xs font-semibold text-slate-900 dark:text-[#ECECEC]">
              Room:{" "}
              <span className="text-indigo-600 dark:text-[#10A37F]">{room}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <ThemeSwitcher compact />
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 dark:bg-[#10A37F] px-2.5 py-1 text-xs font-medium text-white"
            >
              <FiShare2 className="h-3 w-3" />
              Share
            </button>
            <button
              type="button"
              onClick={() => setMobileControlsOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#383838] bg-slate-50 dark:bg-[#2F2F2F] px-2 py-1 text-xs font-medium text-slate-700 dark:text-[#ECECEC]"
              aria-label="Toggle room controls"
            >
              <FiSliders className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {mobileControlsOpen && (
          <div className="mt-2.5 space-y-2 border-t border-slate-100 dark:border-[#383838] pt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-[#A0A0A0]">
              <span className="inline-flex items-center gap-1 font-medium">
                <FiClock className="h-3 w-3 text-indigo-500 dark:text-[#10A37F]" />
                {expiryBadge}
              </span>
              <span className="inline-flex items-center gap-1 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-[#10A37F]" />
                {onlineCount} ONLINE
              </span>
            </div>
            <div className="relative">
              <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 dark:text-[#A0A0A0]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search messages, code, or files..."
                className="w-full rounded-lg border border-slate-200 dark:border-[#383838] bg-white dark:bg-[#2F2F2F] pl-8 pr-2.5 py-1.5 text-xs text-slate-800 dark:text-[#ECECEC] dark:placeholder-[#A0A0A0] focus:border-indigo-500 dark:focus:border-[#10A37F] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                      filter === f.id
                        ? "bg-indigo-600 dark:bg-[#10A37F] text-white"
                        : "bg-slate-100 dark:bg-[#2F2F2F] text-slate-600 dark:text-[#A0A0A0]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <Hide compact />
            </div>
          </div>
        )}
      </div>

      {/* DESKTOP TWO-COLUMN FULL-VIEWPORT WORKSPACE */}
      <div className="mx-auto flex w-full max-w-7xl min-h-0 flex-1 flex-col lg:grid lg:grid-cols-12 lg:gap-4">
        {/* LEFT COLUMN (~65% -> 8/12): ZERO HEADERS, FULL-HEIGHT CHAT + ROUNDED COMPOSER */}
        <section className="lg:col-span-8 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/90 dark:border-[#383838] bg-white dark:bg-[#181818] shadow-xl shadow-slate-200/40 dark:shadow-none">
          {banner && (
            <div
              className="shrink-0 border-b border-amber-200 dark:border-[#383838] bg-amber-50 dark:bg-[#171717] px-3 py-1.5 text-center text-xs text-amber-900 dark:text-amber-300"
              role="status"
            >
              {banner}
            </div>
          )}

          {connection === "reconnecting" && (
            <div className="shrink-0 border-b border-sky-200 dark:border-[#383838] bg-sky-50 dark:bg-[#171717] px-3 py-1.5 text-center text-xs text-sky-900 dark:text-[#A0A0A0] animate-pulse">
              Connection lost — reconnecting…
            </div>
          )}

          {connection === "disconnected" && (
            <div className="shrink-0 border-b border-rose-200 dark:border-[#383838] bg-rose-50 dark:bg-[#171717] px-3 py-1.5 text-center text-xs text-rose-900 dark:text-rose-400 animate-pulse">
              Offline. Check server connection.
            </div>
          )}

          {pinnedMessages.length > 0 && (
            <div className="shrink-0 border-b border-indigo-100 dark:border-[#383838] bg-indigo-50/70 dark:bg-[#171717] px-4 py-2 flex items-center gap-2 text-xs text-indigo-900 dark:text-[#ECECEC]">
              <FiBookmark className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-[#10A37F]" />
              <span className="font-medium shrink-0">
                {pinnedMessages.length} Pinned:
              </span>
              <span className="truncate dark:text-[#A0A0A0]">
                {pinnedMessages[0].message}
              </span>
            </div>
          )}

          {/* Message Feed starts at the very top edge */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/40 dark:bg-[#181818]">
            <div className="mx-auto max-w-3xl px-3 py-3 sm:px-5">
              <MessageList
                messages={filteredMessages}
                feedback={feedback}
                apiBase={API_BASE}
                onDeleteMessage={deleteMessage}
                onTogglePin={togglePin}
                onPreviewPdf={setPreviewFile}
                onNotify={showToast}
              />
            </div>
          </div>

          {/* Clean rounded composer pinned at bottom */}
          <div className="shrink-0 bg-white dark:bg-[#181818] px-3 pb-3 pt-1.5 sm:px-5">
            <div className="mx-auto max-w-3xl">
              <ChatInput
                sendMessage={sendMessage}
                sendFeedback={sendFeedback}
                name={name}
                room={room}
                apiBase={API_BASE}
                disabled={!socket.connected}
                onNotify={showToast}
              />
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN (~35% -> 4/12): ALL HEADERS, ROOM CONTROLS & STUDENT LAB HUB */}
        <aside className="hidden lg:flex lg:col-span-4 h-full min-h-0 flex-col gap-3 overflow-y-auto pr-0.5">
          {/* 1. Top Brand, Theme Switcher & Utility Header */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-[#383838] bg-white/95 dark:bg-[#171717] p-3.5 shadow-sm dark:shadow-none space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-600 dark:bg-none dark:bg-[#2F2F2F] dark:border dark:border-[#383838] text-xs font-semibold text-white dark:text-[#10A37F]">
                  CR
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-[#ECECEC]">
                    ChatRooms
                  </p>
                  <span className="inline-block rounded-full bg-indigo-50 dark:bg-[#2F2F2F] border border-indigo-100 dark:border-[#383838] px-2 py-0.5 text-[9px] font-medium uppercase tracking-wider text-indigo-600 dark:text-[#10A37F]">
                    Lab Edition
                  </span>
                </div>
              </div>
              <ThemeSwitcher compact />
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 dark:border-[#383838] pt-2.5">
              <span className="text-[11px] text-slate-500 dark:text-[#A0A0A0]">
                Quick Cover
              </span>
              <Hide compact />
            </div>
          </div>

          {/* 2. Active Room Control Card + Search & Filter */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-[#383838] bg-white/95 dark:bg-[#171717] p-4 shadow-sm dark:shadow-none space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onLeave}
                className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-[#ECECEC] hover:text-slate-950 transition-colors font-medium bg-slate-100 dark:bg-[#2F2F2F] hover:bg-slate-200/70 dark:hover:bg-[#3A3A3A] border border-slate-200/70 dark:border-[#383838] px-2.5 py-1.5 rounded-lg"
              >
                <FiArrowLeft className="h-3.5 w-3.5" />
                Leave
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowUsers((v) => !v)}
                  onMouseEnter={() => setShowUsers(true)}
                  onMouseLeave={() => setShowUsers(false)}
                  className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#2F2F2F] hover:bg-slate-200 dark:hover:bg-[#3A3A3A] px-2.5 py-1 rounded-full border border-slate-200/70 dark:border-[#383838] transition-colors"
                >
                  <span className="w-1.5 h-1.5 bg-emerald-500 dark:bg-[#10A37F] rounded-full animate-pulse" />
                  <FiUsers className="h-3 w-3 text-slate-500 dark:text-[#A0A0A0]" />
                  <span className="text-[10px] text-slate-700 dark:text-[#ECECEC] font-medium">
                    <span className="text-indigo-600 dark:text-[#10A37F] font-semibold">
                      {onlineCount}
                    </span>{" "}
                    ONLINE
                  </span>
                </button>

                {showUsers && onlineCount > 0 && (
                  <div className="absolute right-0 top-full mt-1.5 w-48 bg-white dark:bg-[#2F2F2F] border border-slate-200 dark:border-[#383838] rounded-xl shadow-xl py-2 z-50">
                    <div className="px-3 py-1 border-b border-slate-100 dark:border-[#383838] text-[9px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#A0A0A0]">
                      Active Members
                    </div>
                    <ul className="max-h-36 overflow-y-auto mt-1">
                      {users.map((u, i) => (
                        <li
                          key={u.tabId || i}
                          className="px-3 py-1.5 text-xs text-slate-700 dark:text-[#ECECEC] hover:bg-slate-50 dark:hover:bg-[#3A3A3A] flex items-center gap-2"
                        >
                          <span className="w-1.5 h-1.5 bg-emerald-400 dark:bg-[#10A37F] rounded-full" />
                          <span className="truncate">{u.name}</span>
                          <span className="text-[9px] text-slate-400 dark:text-[#A0A0A0] ml-auto">
                            #{u.tabId}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#2F2F2F] border border-slate-200/70 dark:border-[#383838] px-3 py-2">
              <div className="text-sm font-medium text-slate-900 dark:text-[#ECECEC]">
                Room:{" "}
                <span className="text-indigo-600 dark:text-[#10A37F] font-semibold font-mono">
                  {room}
                </span>
              </div>
              <span
                className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#181818] border border-slate-200 dark:border-[#383838] px-2.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-[#A0A0A0]"
                title={
                  roomMeta.expiresAt
                    ? `Expires ${new Date(roomMeta.expiresAt).toLocaleString()}`
                    : expiryBadge
                }
              >
                <FiClock className="h-2.5 w-2.5 text-indigo-500 dark:text-[#10A37F]" />
                {expiryBadge}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 dark:bg-[#10A37F] px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 dark:hover:bg-[#0D8A6B] transition-colors"
              >
                <FiShare2 className="h-3.5 w-3.5" />
                Share Link
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 dark:border-[#383838] bg-indigo-50/70 dark:bg-[#2F2F2F] px-3 py-2 text-xs font-medium text-indigo-700 dark:text-[#ECECEC] hover:bg-indigo-100/70 dark:hover:bg-[#3A3A3A] transition-colors"
              >
                Manage Links
              </button>
            </div>

            {/* Compact Search & Filter */}
            <div className="space-y-2 border-t border-slate-100 dark:border-[#383838] pt-2.5">
              <div className="relative">
                <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 dark:text-[#A0A0A0]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search messages, code, or files..."
                  className="w-full rounded-xl border border-slate-200 dark:border-[#383838] bg-slate-50/60 dark:bg-[#2F2F2F] pl-8 pr-2.5 py-1.5 text-xs text-slate-800 dark:text-[#ECECEC] placeholder-slate-400 dark:placeholder-[#A0A0A0] focus:bg-white dark:focus:bg-[#2F2F2F] focus:border-indigo-500 dark:focus:border-[#10A37F] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      filter === f.id
                        ? "bg-indigo-600 dark:bg-[#10A37F] text-white"
                        : "bg-slate-100 dark:bg-[#2F2F2F] text-slate-600 dark:text-[#A0A0A0] hover:bg-slate-200/70 dark:hover:bg-[#3A3A3A] dark:hover:text-[#ECECEC]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Student Lab Workspace Section */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-[#383838] bg-white/95 dark:bg-[#171717] p-4 shadow-sm dark:shadow-none space-y-2.5">
            <div className="rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 dark:bg-none dark:bg-[#2F2F2F] dark:border dark:border-[#383838] p-3.5 text-white dark:text-[#ECECEC]">
              <span className="inline-block rounded-full bg-white/20 dark:bg-[#181818] dark:border dark:border-[#383838] px-2 py-0.5 text-[9px] font-medium uppercase tracking-wider dark:text-[#10A37F]">
                Student Lab Hub
              </span>
              <h3 className="mt-2 text-sm font-semibold tracking-tight">
                Your Lab Workspace
              </h3>
              <p className="mt-0.5 text-[11px] text-indigo-100 dark:text-[#A0A0A0] leading-relaxed">
                Share notes, code snippets, and PDFs with your classmates.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/70 dark:border-[#383838] bg-slate-50/70 dark:bg-[#2F2F2F] p-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-100 dark:bg-[#181818] text-indigo-600 dark:text-[#10A37F]">
                  <FiBookOpen className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-[#ECECEC]">
                    Share Knowledge
                  </h4>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#A0A0A0] leading-snug">
                    Exchange useful lab materials, notes, and PDFs in real time.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/70 dark:border-[#383838] bg-slate-50/70 dark:bg-[#2F2F2F] p-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 dark:bg-[#181818] text-emerald-600 dark:text-[#10A37F]">
                  <FiZap className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-[#ECECEC]">
                    Quick Access
                  </h4>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#A0A0A0] leading-snug">
                    Find and copy important code snippets and files easily on lab PCs.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/70 dark:border-[#383838] bg-slate-50/70 dark:bg-[#2F2F2F] p-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 dark:bg-[#181818] text-amber-600 dark:text-[#A0A0A0]">
                  <FiFolder className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-[#ECECEC]">
                    Stay Organized
                  </h4>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#A0A0A0] leading-snug">
                    Pin key messages and filter by Code or PDFs to keep resources together.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-indigo-100 dark:border-[#383838] bg-indigo-50/60 dark:bg-[#2F2F2F] p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-900 dark:text-[#10A37F]">
                <FiCopy className="h-3.5 w-3.5 text-indigo-600 dark:text-[#10A37F] shrink-0" />
                <span>Helpful Lab Tip</span>
              </div>
              <p className="mt-1 text-[11px] text-indigo-800/80 dark:text-[#A0A0A0] leading-relaxed">
                Use <strong>Copy Code</strong> on any snippet to preserve exact indentation, or generate a temporary read-only link above.
              </p>
            </div>
          </div>
        </aside>
      </div>

      <PdfPreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onNotify={showToast}
      />
      <ShareLinkModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        room={room}
        userName={name}
        apiBase={API_BASE}
        onNotify={showToast}
      />
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
