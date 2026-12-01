/**
 * Copies text to clipboard using Clipboard API with a hidden textarea fallback.
 * Never throws; returns { ok, error }.
 */
export async function copyText(text) {
  const value = String(text ?? "");
  if (!value) {
    return { ok: false, error: "Nothing to copy." };
  }

  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(value);
      return { ok: true };
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    if (ok) return { ok: true };
    return { ok: false, error: "Clipboard permission denied." };
  } catch (err) {
    return { ok: false, error: err?.message || "Failed to copy to clipboard." };
  }
}

/**
 * Formats all question messages as clean, numbered plain text.
 */
export function formatAllQuestionsPlainText(messages = []) {
  const questions = (messages || []).filter((m) => Boolean(m.isQuestion) && m.message);
  if (questions.length === 0) return "";
  return questions
    .map((q, idx) => `${idx + 1}. ${String(q.message).replace(/\r\n/g, "\n").trim()}`)
    .join("\n\n");
}
