import { FiCheckCircle, FiAlertCircle, FiInfo, FiX } from "react-icons/fi";

export function ToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const styles =
          t.type === "error"
            ? "bg-rose-950 text-rose-50 border-rose-800"
            : t.type === "info"
            ? "bg-slate-900 text-slate-50 border-slate-700"
            : "bg-emerald-950 text-emerald-50 border-emerald-800";

        const Icon =
          t.type === "error"
            ? FiAlertCircle
            : t.type === "info"
            ? FiInfo
            : FiCheckCircle;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md transition-all ${styles}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="opacity-70 hover:opacity-100 p-0.5"
              aria-label="Dismiss notification"
            >
              <FiX className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
