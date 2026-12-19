import { forwardRef, useRef, useEffect, useState } from "react";
import moment from "moment";
import {
  FiCopy,
  FiTrash2,
  FiBookmark,
  FiFileText,
  FiDownload,
  FiEye,
  FiLink,
  FiCheck,
} from "react-icons/fi";
import { copyText } from "../utils/clipboard";

function messageTimestamp(msg) {
  const raw = msg?.createdAt ?? msg?.dateTime;
  if (raw == null || raw === "") return null;
  if (typeof raw === "object" && raw !== null && "$date" in raw) {
    return raw.$date;
  }
  return raw;
}

function formatMessageTime(dateInput) {
  if (dateInput == null || dateInput === "") return "";
  const then = moment(dateInput);
  if (!then.isValid()) return "";
  const now = moment();
  const sec = Math.max(0, now.diff(then, "seconds"));
  const min = now.diff(then, "minutes");
  const hrs = now.diff(then, "hours");
  const days = now.diff(then, "days");

  if (sec < 10) return "Just now";
  if (sec < 60) return `${sec}s ago`;
  if (min < 60) return `${min}m ago`;
  if (hrs < 24) return `${hrs}h ago`;
  if (days < 7) return `${days}d ago`;
  return then.format("MMM D, YYYY [at] h:mm A");
}

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const getAvatarColor = (name) => {
  const colors = [
    "bg-emerald-500 text-white",
    "bg-sky-500 text-white",
    "bg-amber-500 text-white",
    "bg-rose-500 text-white",
    "bg-indigo-500 text-white",
    "bg-teal-500 text-white",
    "bg-violet-500 text-white",
    "bg-fuchsia-500 text-white",
  ];
  let hash = 0;
  const cleanName = name || "Anonymous";
  for (let i = 0; i < cleanName.length; i++) {
    hash = cleanName.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash % colors.length)];
};

const getInitials = (name) => {
  if (!name) return "?";
  return name.trim().charAt(0).toUpperCase();
};

function renderFormattedMessage(message, onCopyCode) {
  if (typeof message !== "string") return message;

  const parts = message.split(/(```[\s\S]*?```)/g);

  return parts.map((part, index) => {
    if (part.startsWith("```") && part.endsWith("```")) {
      const match = part.match(/^```(\w*)\n?([\s\S]*?)```$/);
      const language = match ? match[1] : "";
      const code = match ? match[2] : part.slice(3, -3);

      return (
        <div
          key={index}
          className="my-2 overflow-hidden rounded-xl border border-slate-700 dark:border-[#383838] bg-slate-950 dark:bg-[#171717] text-slate-100 dark:text-[#ECECEC] font-mono text-[13px] text-left max-w-full"
        >
          <div className="flex items-center justify-between bg-slate-900 dark:bg-[#2F2F2F] px-3.5 py-1.5 text-[11px] text-slate-400 dark:text-[#A0A0A0] font-sans border-b border-slate-800 dark:border-[#383838] select-none">
            <span className="font-medium lowercase tracking-wide">{language || "code"}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCopyCode(code);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-slate-800 dark:bg-[#181818] dark:border dark:border-[#383838] px-2 py-0.5 text-[11px] font-medium text-slate-200 dark:text-[#ECECEC] hover:bg-indigo-600 dark:hover:bg-[#10A37F] hover:text-white transition-colors"
            >
              <FiCopy className="h-3 w-3" />
              Copy code
            </button>
          </div>
          <pre className="whitespace-pre overflow-x-auto p-3.5 leading-relaxed">
            <code>{code}</code>
          </pre>
        </div>
      );
    }

    return (
      <span key={index} className="whitespace-pre-wrap">
        {part}
      </span>
    );
  });
}

function CustomAudioPlayer({ src, isOwn }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().catch((err) => console.log("Playback error:", err));
      setIsPlaying(true);
    }
  };

  const formatAudioTime = (time) => {
    if (isNaN(time)) return "0:00";
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div
      className={`flex items-center gap-3 p-2.5 rounded-xl border w-[220px] select-none ${
        isOwn
          ? "bg-white/95 text-slate-800 border-indigo-100 shadow-sm dark:bg-[#0D1117] dark:text-[#E6EDF3] dark:border-[#30363D]"
          : "bg-slate-100 text-slate-800 border-slate-200 dark:bg-[#0D1117] dark:text-[#E6EDF3] dark:border-[#30363D]"
      }`}
    >
      <audio
        ref={audioRef}
        src={src}
        onTimeUpdate={() => audioRef.current && setCurrentTime(audioRef.current.currentTime)}
        onLoadedMetadata={() => audioRef.current && setDuration(audioRef.current.duration || 0)}
        onEnded={() => setIsPlaying(false)}
        className="hidden"
      />

      <button
        onClick={togglePlay}
        type="button"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white transition ${
          isOwn ? "bg-indigo-600 hover:bg-indigo-700" : "bg-slate-800 hover:bg-slate-900"
        }`}
      >
        {isPlaying ? "❚❚" : "▶"}
      </button>

      <div className="flex-1 flex flex-col gap-1 min-w-0">
        <input
          type="range"
          min="0"
          max={duration || 100}
          value={currentTime}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (audioRef.current) audioRef.current.currentTime = val;
            setCurrentTime(val);
          }}
          className="h-1 w-full cursor-pointer accent-indigo-600"
        />
        <div className="flex justify-between text-[9px] font-mono text-slate-500">
          <span>{formatAudioTime(currentTime)}</span>
          <span>{formatAudioTime(duration)}</span>
        </div>
      </div>
    </div>
  );
}

const MessageList = forwardRef(
  (
    {
      messages,
      feedback,
      apiBase,
      onDeleteMessage,
      onTogglePin,
      onPreviewPdf,
      onNotify,
      readOnly = false,
      fileUrlBuilder,
      autoScroll = true,
    },
    ref
  ) => {
    const bottomRef = useRef(null);
    const [copiedId, setCopiedId] = useState(null);
    const [timeTick, setTimeTick] = useState(0);

    useEffect(() => {
      const id = window.setInterval(() => setTimeTick((t) => t + 1), 45_000);
      return () => window.clearInterval(id);
    }, []);

    useEffect(() => {
      if (autoScroll) {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }
    }, [messages, feedback, autoScroll]);

    void timeTick;

    const getUrls = (fileId, fileName) => {
      if (typeof fileUrlBuilder === "function") {
        return fileUrlBuilder(fileId, fileName);
      }
      const encodedId = encodeURIComponent(fileId);
      const encodedName = encodeURIComponent(fileName || "file");
      return {
        previewUrl: `${apiBase}/api/files/${encodedId}?inline=1`,
        downloadUrl: `${apiBase}/api/files/${encodedId}?original=${encodedName}`,
      };
    };

    const handleCopy = async (text, rowKey, label = "Copied to clipboard") => {
      const res = await copyText(text);
      if (res.ok) {
        if (rowKey) {
          setCopiedId(rowKey);
          setTimeout(() => setCopiedId((c) => (c === rowKey ? null : c)), 1600);
        }
        onNotify?.(label, "success");
      } else {
        onNotify?.(res.error || "Copy failed", "error");
      }
    };

    if (!messages || messages.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-16 text-center px-4">
          <div className="h-12 w-12 rounded-2xl bg-slate-100 dark:bg-[#161B22] dark:border dark:border-[#30363D] text-slate-400 dark:text-[#8B949E] flex items-center justify-center mb-3">
            <FiFileText className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-slate-700 dark:text-[#E6EDF3]">
            No items to display yet
          </p>
          <p className="text-xs text-slate-400 dark:text-[#8B949E] mt-1 max-w-xs">
            {readOnly
              ? "No messages, code snippets, or files match your current filter."
              : "Share notes, paste code with ```backticks```, or upload a PDF."}
          </p>
        </div>
      );
    }

    return (
      <ul ref={ref} className="flex flex-col gap-4 py-3">
        {messages.map((msg, index) => {
          const rawId = msg.document?._id ?? msg.documentId;
          const fileId = rawId != null && rawId !== "" ? String(rawId) : "";
          const fileName = msg.document?.fileName || "file";
          const mimeType = msg.document?.mimeType || "";
          const fileSize = msg.document?.fileSize || 0;

          const isFile = msg.kind === "file" && fileId.length > 0;
          const isImage =
            isFile &&
            (mimeType.startsWith("image/") ||
              /\.(png|jpe?g|gif|webp)$/i.test(fileName));
          const isPdf =
            isFile &&
            (mimeType === "application/pdf" || /\.pdf$/i.test(fileName));
          const isDoc =
            isFile &&
            (mimeType === "application/msword" ||
              mimeType ===
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
              /\.(doc|docx)$/i.test(fileName));
          const isCsv =
            isFile &&
            (mimeType === "text/csv" || /\.csv$/i.test(fileName));
          const isExcel =
            isFile &&
            !isCsv &&
            (mimeType === "application/vnd.ms-excel" ||
              mimeType ===
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
              /\.(xls|xlsx)$/i.test(fileName));
          const isTxt =
            isFile &&
            (!isCsv && (mimeType === "text/plain" || /\.txt$/i.test(fileName)));
          const isAudio =
            isFile &&
            (mimeType.startsWith("audio/") ||
              /\.(webm|wav|mp3|ogg|m4a)$/i.test(fileName));

          const fileTypeLabel = isPdf
            ? "PDF Document"
            : isDoc
            ? "Word Document"
            : isExcel
            ? "Excel Spreadsheet"
            : isCsv
            ? "CSV Spreadsheet"
            : isTxt
            ? "Text File"
            : "Attachment";

          const { previewUrl, downloadUrl } = isFile
            ? getUrls(fileId, fileName)
            : { previewUrl: "", downloadUrl: "" };

          const key = msg._id != null ? String(msg._id) : `m-${index}`;
          const isOwn = !readOnly && Boolean(msg.isOwn);

          const copyPayload = isFile
            ? `${msg.message || fileName}\n${downloadUrl}`
            : msg.message || "";
          const copyLabel = isPdf ? "PDF link copied" : "Message copied";

          return (
            <li
              key={key}
              className={`flex ${isOwn ? "justify-end" : "justify-start"} px-2`}
            >
              <div
                className={`flex gap-2.5 max-w-[88%] sm:max-w-[78%] ${
                  isOwn ? "flex-row-reverse" : "flex-row"
                } items-start`}
              >
                {!isOwn && (
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-extrabold text-[11px] uppercase shadow-sm shrink-0 mt-4 select-none ${getAvatarColor(
                      msg.name
                    )}`}
                  >
                    {getInitials(msg.name)}
                  </div>
                )}

                <div className={`flex flex-col gap-1 min-w-0 ${isOwn ? "items-end" : "items-start"}`}>
                  <div className="flex flex-wrap items-center gap-1.5 px-1">
                    {!isOwn && (
                      <span className="text-xs font-semibold text-slate-800 dark:text-[#ECECEC]">
                        {msg.name}
                      </span>
                    )}
                    {msg.isPinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 dark:bg-[#10A37F]/15 border border-indigo-200 dark:border-[#10A37F]/40 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-[#10A37F]">
                        <FiBookmark className="h-2.5 w-2.5" />
                        Pinned
                      </span>
                    )}
                    <span className="text-[10px] font-normal text-slate-400 dark:text-[#A0A0A0] select-none">
                      {formatMessageTime(messageTimestamp(msg))}
                    </span>
                  </div>

                  <div
                    className={`rounded-2xl px-4 py-2.5 text-[14.5px] leading-relaxed break-words text-left shadow-sm dark:shadow-none transition-colors ${
                      isOwn
                        ? "rounded-tr-sm bg-gradient-to-tr from-indigo-600 to-violet-600 text-white border border-indigo-600/30 dark:bg-none dark:bg-[#2F2F2F] dark:text-[#ECECEC] dark:border-[#383838]"
                        : "rounded-tl-sm bg-white text-slate-800 border border-slate-200/90 dark:bg-[#171717] dark:text-[#ECECEC] dark:border-[#383838]"
                    }`}
                  >
                    {isImage && (
                      <div className="mb-2">
                        <img
                          src={previewUrl}
                          alt={fileName}
                          className="rounded-lg max-h-64 w-full object-contain border border-slate-200/40 dark:border-[#383838] bg-slate-900/5"
                          loading="lazy"
                        />
                      </div>
                    )}

                    {!isFile && (
                      <div className="whitespace-pre-wrap leading-relaxed font-normal">
                        {renderFormattedMessage(msg.message, (code) =>
                          handleCopy(code, null, "Code copied with indentation")
                        )}
                      </div>
                    )}

                    {isFile && !isImage && (
                      <div>
                        {isAudio ? (
                          <div className="my-1">
                            <CustomAudioPlayer src={previewUrl} isOwn={isOwn} />
                            <p
                              className={`text-[10px] mt-1 font-semibold truncate max-w-[220px] ${
                                isOwn ? "text-indigo-100" : "text-slate-500"
                              }`}
                            >
                              {fileName}
                            </p>
                          </div>
                        ) : (
                          <div
                            className={`flex flex-col gap-2 rounded-xl border p-3 ${
                              isOwn
                                ? "border-white/20 bg-white/10 dark:border-[#383838] dark:bg-[#181818]"
                                : "border-slate-200 bg-slate-50 dark:border-[#383838] dark:bg-[#181818]"
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                  isOwn
                                    ? "bg-white/20 text-white dark:bg-[#2F2F2F] dark:text-[#10A37F]"
                                    : "bg-rose-100 text-rose-600 dark:bg-[#2F2F2F] dark:text-[#10A37F]"
                                }`}
                              >
                                <FiFileText className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold">{fileName}</p>
                                <p
                                  className={`text-[10px] ${
                                    isOwn
                                      ? "text-indigo-100 dark:text-[#A0A0A0]"
                                      : "text-slate-500 dark:text-[#A0A0A0]"
                                  }`}
                                >
                                  {fileTypeLabel}
                                  {fileSize ? ` · ${formatFileSize(fileSize)}` : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {isPdf && onPreviewPdf && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onPreviewPdf({ fileName, previewUrl, downloadUrl })
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                                    isOwn
                                      ? "bg-white text-indigo-700 hover:bg-indigo-50 dark:bg-[#10A37F] dark:text-white dark:hover:bg-[#0D8A6B]"
                                      : "bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-[#10A37F] dark:hover:bg-[#0D8A6B]"
                                  }`}
                                >
                                  <FiEye className="h-3 w-3" />
                                  Preview PDF
                                </button>
                              )}
                              {!isPdf && (isDoc || isExcel || isCsv || isTxt) && (
                                <a
                                  href={previewUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                                    isOwn
                                      ? "bg-white/20 text-white hover:bg-white/30 dark:bg-[#2F2F2F] dark:border dark:border-[#383838] dark:text-[#ECECEC] dark:hover:bg-[#3A3A3A]"
                                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#383838] dark:bg-[#2F2F2F] dark:text-[#ECECEC] dark:hover:bg-[#3A3A3A]"
                                  }`}
                                >
                                  <FiEye className="h-3 w-3" />
                                  Open
                                </a>
                              )}
                              <a
                                href={downloadUrl}
                                download={fileName}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                                  isOwn
                                    ? "bg-white/20 text-white hover:bg-white/30 dark:bg-[#2F2F2F] dark:border dark:border-[#383838] dark:text-[#ECECEC] dark:hover:bg-[#3A3A3A]"
                                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#383838] dark:bg-[#2F2F2F] dark:text-[#ECECEC] dark:hover:bg-[#3A3A3A]"
                                }`}
                              >
                                <FiDownload className="h-3 w-3" />
                                Download
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(downloadUrl, `pdf-${key}`, "PDF link copied")
                                }
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                                  isOwn
                                    ? "bg-white/20 text-white hover:bg-white/30 dark:bg-[#2F2F2F] dark:border dark:border-[#383838] dark:text-[#ECECEC] dark:hover:bg-[#3A3A3A]"
                                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#383838] dark:bg-[#2F2F2F] dark:text-[#ECECEC] dark:hover:bg-[#3A3A3A]"
                                }`}
                              >
                                <FiLink className="h-3 w-3" />
                                Copy Link
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {isImage && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <a
                          href={downloadUrl}
                          download={fileName}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            isOwn
                              ? "bg-white/20 text-white hover:bg-white/30"
                              : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <FiDownload className="h-3 w-3" />
                          Download Image
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Action Bar */}
                  <div className="flex flex-wrap items-center gap-1.5 px-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(copyPayload, key, copyLabel)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-slate-500 dark:text-[#8B949E] hover:bg-slate-200/70 dark:hover:bg-[#21262D] hover:text-slate-800 dark:hover:text-[#E6EDF3] transition"
                    >
                      {copiedId === key ? (
                        <FiCheck className="h-3 w-3 text-emerald-600 dark:text-[#3FB950]" />
                      ) : (
                        <FiCopy className="h-3 w-3" />
                      )}
                      {isFile ? "Copy Link" : "Copy"}
                    </button>

                    {!readOnly && onTogglePin && (
                      <button
                        type="button"
                        onClick={() => onTogglePin(msg._id)}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                          msg.isPinned
                            ? "text-indigo-700 bg-indigo-50 hover:bg-indigo-100 dark:text-[#3FB950] dark:bg-[#3FB950]/15 dark:hover:bg-[#3FB950]/25"
                            : "text-slate-500 dark:text-[#8B949E] hover:bg-slate-200/70 dark:hover:bg-[#21262D] hover:text-slate-800 dark:hover:text-[#E6EDF3]"
                        }`}
                      >
                        <FiBookmark className="h-3 w-3" />
                        {msg.isPinned ? "Unpin" : "Pin"}
                      </button>
                    )}

                    {!readOnly && isOwn && onDeleteMessage && (
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(msg._id)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-rose-500 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-700 transition"
                      >
                        <FiTrash2 className="h-3 w-3" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}

        {feedback && (
          <li className="flex justify-start px-2 py-1 animate-pulse">
            <div className="flex gap-2 items-center">
              <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs bg-slate-200 dark:bg-[#21262D] text-slate-600 dark:text-[#8B949E]">
                💬
              </div>
              <div className="px-3 py-2 rounded-2xl bg-white dark:bg-[#161B22] text-slate-600 dark:text-[#8B949E] border border-slate-200 dark:border-[#30363D] shadow-sm dark:shadow-none text-xs font-medium">
                {feedback}
              </div>
            </div>
          </li>
        )}

        <div ref={bottomRef} />
      </ul>
    );
  }
);

export default MessageList;
