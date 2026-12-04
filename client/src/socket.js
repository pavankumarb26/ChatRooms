import { io } from "socket.io-client";
import { SOCKET_ORIGIN } from "./apiBase.js";

const socket = io(SOCKET_ORIGIN, {
  path: "/socket.io",
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 800,
  reconnectionDelayMax: 10_000,
  timeout: 20_000,
  transports: ["websocket", "polling"],
});

/** Server sends { roomId, availability, expiresAt, messages }; older clients may receive a string room id only. */
export function parseRoomJoined(payload) {
  if (payload == null) {
    return { roomId: "", availability: null, expiresAt: null, messages: [] };
  }
  if (typeof payload === "string") {
    return { roomId: payload, availability: null, expiresAt: null, messages: [] };
  }
  return {
    roomId: payload.roomId ?? "",
    availability: payload.availability ?? null,
    expiresAt: payload.expiresAt ?? null,
    messages: Array.isArray(payload.messages) ? payload.messages : [],
  };
}

export default socket;
