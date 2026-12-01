import { FiDownload, FiLink, FiX, FiFileText, FiExternalLink } from "react-icons/fi";
import { copyText } from "../utils/clipboard";

export default function PdfPreviewModal({ file, onClose, onNotify }) {
  if (!file) return null;

  const handleCopyLink = async () => {
    const res = await copyText(file.downloadUrl || file.previewUrl);
    if (onNotify) {
      onNotify(
        res.ok ? "PDF link copied to clipboard" : res.error || "Copy failed",
        res.ok ? "success" : "error"
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${file.fileName}`}
    >
      <div className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-600">
              <FiFileText className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-900">
                {file.fileName}
              </h3>
              <p className="text-[11px] text-slate-500">PDF Document Preview</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              <FiLink className="h-3.5 w-3.5" />
              Copy Link
            </button>
            <a
              href={file.previewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              <FiExternalLink className="h-3.5 w-3.5" />
              New Tab
            </a>
            <a
              href={file.downloadUrl}
              download={file.fileName}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition"
            >
              <FiDownload className="h-3.5 w-3.5" />
              Download
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition"
              aria-label="Close preview"
            >
              <FiX className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100">
          <iframe
            src={file.previewUrl}
            title={file.fileName}
            className="h-full w-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
