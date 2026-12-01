import { useRef, useState, useEffect } from "react";
import { FiPaperclip, FiSmile, FiMic, FiSend } from "react-icons/fi";

export default function ChatInput({
  sendMessage,
  sendFeedback,
  name,
  room,
  apiBase,
  disabled = false,
  onNotify,
}) {
  const [input, setInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [showEmoji, setShowEmoji] = useState(false);

  const fileRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const submitCurrent = () => {
    if (disabled || isRecording) return;
    if (!input.trim()) return;
    sendMessage(input.replace(/\r\n/g, "\n"));
    setInput("");
    sendFeedback("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitCurrent();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submitCurrent();
    }
  };

  const uploadFile = async (file) => {
    if (disabled || !file || !room) return;

    setUploading(true);
    sendFeedback("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("room", room);
      fd.append("userName", name || "Anonymous");
      const caption = input.trim();
      if (caption) fd.append("caption", caption);

      const res = await fetch(`${apiBase}/api/upload`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Upload failed");
      if (caption) setInput("");
      onNotify?.(`Uploaded ${file.name}`, "success");
    } catch (err) {
      const fallback =
        err?.message === "Failed to fetch"
          ? "Upload failed: backend unreachable or blocked by CORS."
          : err?.message || "Upload failed";
      onNotify?.(fallback, "error");
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) uploadFile(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) uploadFile(file);
  };

  const startRecording = async () => {
    if (disabled || uploading) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const audioFile = new File([audioBlob], `voice-note-${Date.now()}.webm`, {
          type: "audio/webm",
        });
        stream.getTracks().forEach((track) => track.stop());
        uploadFile(audioFile);
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordSec(0);
      timerRef.current = setInterval(() => setRecordSec((prev) => prev + 1), 1000);
    } catch (err) {
      onNotify?.("Microphone access denied: " + err.message, "error");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const formatTime = (totalSec) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const popularEmojis = [
    "😀", "👍", "🔥", "💻",
    "📚", "📝", "✅", "⚠️",
    "🚀", "💡", "🎯", "👏",
  ];

  return (
    <div
      className="w-full max-w-full relative"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {isDragging && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-indigo-500 bg-indigo-50/90 text-indigo-900 backdrop-blur-sm pointer-events-none">
          <span className="text-xs font-bold">Drop PDF or image to upload</span>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        id="chat-file"
        accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.webm,.wav,.mp3,.ogg,.m4a"
        onChange={handleFileChange}
        disabled={uploading || disabled}
        className="hidden"
      />

      <form
        onSubmit={handleSubmit}
        className={`flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-sm relative focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15 transition-all duration-150 ${
          disabled ? "opacity-60" : ""
        }`}
      >
        <textarea
          value={input}
          rows={1}
          disabled={disabled || isRecording}
          onChange={(e) => setInput(e.target.value)}
          onFocus={() => !disabled && sendFeedback(`${name} is typing...`)}
          onKeyDown={(e) => {
            if (!disabled) sendFeedback(`✍ ${name} is typing...`);
            handleKeyDown(e);
          }}
          onBlur={() => sendFeedback("")}
          placeholder={
            isRecording
              ? "Recording voice note..."
              : disabled
              ? "Waiting for connection…"
              : "Type a message or paste code with ```lang ... ``` (Ctrl+Enter to send)"
          }
          className="w-full min-h-[38px] max-h-28 resize-y rounded-lg border-0 px-2 py-1.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:bg-slate-50 font-medium"
        />

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5 relative">
          <div className="flex items-center gap-1">
            <label
              htmlFor="chat-file"
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition ${
                disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
              }`}
              title="Upload PDF or Image"
            >
              <FiPaperclip className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">PDF / Image</span>
            </label>

            <button
              type="button"
              disabled={disabled}
              onClick={() => setShowEmoji(!showEmoji)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
              title="Insert Emoji"
            >
              <FiSmile className="h-4 w-4" />
            </button>

            {showEmoji && (
              <div className="absolute bottom-full left-0 mb-2 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-xl z-50 grid grid-cols-4 gap-1">
                {popularEmojis.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setInput((prev) => prev + emoji);
                      setShowEmoji(false);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-slate-100 transition"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {!isRecording ? (
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={startRecording}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 transition"
                title="Record Voice Note"
              >
                <FiMic className="h-4 w-4" />
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-lg text-rose-600 font-semibold text-xs animate-pulse">
                <span className="w-1.5 h-1.5 bg-rose-600 rounded-full" />
                <span>REC {formatTime(recordSec)}</span>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="bg-rose-600 text-white rounded px-1.5 py-0.5 hover:bg-rose-700"
                >
                  Stop
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {uploading && (
              <span className="text-xs text-indigo-600 animate-pulse font-semibold">
                Uploading…
              </span>
            )}
            <button
              type="submit"
              disabled={uploading || disabled || isRecording}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-bold text-white transition shadow-sm disabled:opacity-50"
            >
              <FiSend className="h-3.5 w-3.5" />
              Send
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
