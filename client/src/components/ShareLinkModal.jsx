import { useEffect, useState, useCallback } from "react";
import { FiLink, FiCopy, FiTrash2, FiX, FiClock, FiCheck } from "react-icons/fi";
import { copyText } from "../utils/clipboard";

const DURATION_OPTIONS = [
  { value: "1h", label: "1 Hour" },
  { value: "24h", label: "24 Hours" },
  { value: "7d", label: "7 Days" },
];

export default function ShareLinkModal({
  open,
  onClose,
  room,
  userName,
  apiBase,
  onNotify,
}) {
  const [duration, setDuration] = useState("24h");
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedCode, setCopiedCode] = useState(null);

  const buildPublicUrl = (code) => `${window.location.origin}/r/${code}`;

  const fetchLinks = useCallback(async () => {
    if (!open || !room) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(`${apiBase}/api/rooms/${encodeURIComponent(room)}/share`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed to load links (${res.status})`);
      setLinks(Array.isArray(data.links) ? data.links : []);
    } catch (err) {
      const msg = err.message || "Could not load sharing links";
      setErrorMsg(msg);
      onNotify?.(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [apiBase, onNotify, open, room]);

  useEffect(() => {
    fetchLinks();
  }, [fetchLinks]);

  if (!open) return null;

  const handleCreate = async () => {
    setCreating(true);
    setErrorMsg("");
    try {
      const res = await fetch(`${apiBase}/api/rooms/${encodeURIComponent(room)}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duration, createdBy: userName || "Anonymous" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Could not create link (${res.status})`);
      setLinks((prev) => [data.link, ...prev]);
      onNotify?.("Temporary read-only link created", "success");
    } catch (err) {
      const msg = err.message || "Could not create sharing link";
      setErrorMsg(msg);
      onNotify?.(msg, "error");
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (code) => {
    const res = await copyText(buildPublicUrl(code));
    if (res.ok) {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode((c) => (c === code ? null : c)), 1800);
      onNotify?.("Sharing link copied to clipboard", "success");
    } else {
      onNotify?.(res.error || "Failed to copy link", "error");
    }
  };

  const handleRevoke = async (code) => {
    if (!window.confirm("Revoke this sharing link? Visitors will immediately lose access.")) {
      return;
    }
    try {
      const res = await fetch(
        `${apiBase}/api/rooms/${encodeURIComponent(room)}/share/${encodeURIComponent(code)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to revoke link");
      setLinks((prev) =>
        prev.map((l) => (l.code === code ? { ...l, revokedAt: data.revokedAt } : l))
      );
      onNotify?.("Sharing link revoked", "info");
    } catch (err) {
      onNotify?.(err.message || "Could not revoke link", "error");
    }
  };

  const nowMs = Date.now();

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/60 dark:bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share Read-Only Room Link"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 dark:border-[#383838] bg-white dark:bg-[#171717] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#383838] bg-slate-50 dark:bg-[#171717] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 dark:bg-[#2F2F2F] text-indigo-600 dark:text-[#10A37F]">
              <FiLink className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#ECECEC]">
                Share Read-Only Link
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-[#A0A0A0]">
                Lab visitors can view & copy messages, code, and PDFs without editing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 dark:text-[#A0A0A0] hover:bg-slate-200 dark:hover:bg-[#2F2F2F] hover:text-slate-700 dark:hover:text-[#ECECEC]"
            aria-label="Close"
          >
            <FiX className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-[#A0A0A0] mb-2">
              Link Expiration
            </label>
            <div className="grid grid-cols-3 gap-2">
              {DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDuration(opt.value)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    duration === opt.value
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500/20 dark:border-[#10A37F] dark:bg-[#10A37F]/15 dark:text-[#10A37F] dark:ring-0"
                      : "border-slate-200 dark:border-[#383838] bg-white dark:bg-[#181818] text-slate-600 dark:text-[#A0A0A0] hover:bg-slate-50 dark:hover:bg-[#2F2F2F]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCreate}
              disabled={creating}
              className="mt-3 w-full rounded-xl bg-indigo-600 dark:bg-[#10A37F] px-4 py-2.5 text-xs font-semibold text-white shadow-sm dark:shadow-none hover:bg-indigo-700 dark:hover:bg-[#0D8A6B] disabled:opacity-60 transition"
            >
              {creating ? "Generating Short Link..." : "Generate Short Link"}
            </button>
          </div>

          <div>
            <h4 className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-[#A0A0A0] mb-2">
              Generated Links
            </h4>
            {loading ? (
              <p className="text-xs text-slate-400 dark:text-[#A0A0A0] py-4 text-center">
                Loading links...
              </p>
            ) : links.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 dark:border-[#383838] py-5 text-center text-xs text-slate-400 dark:text-[#A0A0A0]">
                No sharing links created yet.
              </p>
            ) : (
              <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {links.map((link) => {
                  const isRevoked = Boolean(link.revokedAt);
                  const isExpired = new Date(link.expiresAt).getTime() <= nowMs;
                  const active = !isRevoked && !isExpired;
                  const url = buildPublicUrl(link.code);

                  return (
                    <li
                      key={link.code}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                        active
                          ? "border-slate-200 dark:border-[#383838] bg-slate-50/70 dark:bg-[#2F2F2F]"
                          : "border-slate-200/70 dark:border-[#383838]/60 bg-slate-100/60 dark:bg-[#181818]/60 opacity-65"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <code className="truncate text-xs font-semibold text-indigo-700 dark:text-[#10A37F]">
                            /r/{link.code}
                          </code>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase ${
                              isRevoked
                                ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400"
                                : isExpired
                                ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400"
                                : "bg-emerald-100 dark:bg-[#10A37F]/15 text-emerald-700 dark:text-[#10A37F]"
                            }`}
                          >
                            {isRevoked ? "Revoked" : isExpired ? "Expired" : "Active"}
                          </span>
                        </div>
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 dark:text-[#A0A0A0]">
                          <FiClock className="h-3 w-3 shrink-0" />
                          Expires {new Date(link.expiresAt).toLocaleString()}
                        </p>
                      </div>

                      {active && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopy(link.code)}
                            title={url}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#383838] bg-white dark:bg-[#181818] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-[#ECECEC] hover:bg-slate-100 dark:hover:bg-[#3A3A3A]"
                          >
                            {copiedCode === link.code ? (
                              <FiCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10A37F]" />
                            ) : (
                              <FiCopy className="h-3.5 w-3.5" />
                            )}
                            Copy
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevoke(link.code)}
                            title="Revoke link"
                            className="rounded-lg border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#181818] p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          >
                            <FiTrash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
