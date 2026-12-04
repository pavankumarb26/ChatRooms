/** Backend origin for REST (uploads / downloads). Override with VITE_API_URL in .env */
const rawApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/$/, "");
const rawSocketUrl = import.meta.env.VITE_SOCKET_URL?.trim().replace(/\/$/, "");

export const API_BASE =
  rawApiUrl || (import.meta.env.DEV ? "http://localhost:5000" : window.location.origin);

/** Socket.IO server origin (same host as API unless VITE_SOCKET_URL is set). */
export const SOCKET_ORIGIN = rawSocketUrl || API_BASE;
