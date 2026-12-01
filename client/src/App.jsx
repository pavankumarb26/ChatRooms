import { useEffect, useState } from "react";
import Home from "./pages/Home.jsx";
import Chat from "./components/Chat.jsx";
import SharedRoomPage from "./pages/SharedRoomPage.jsx";
import AppLayout from "./components/AppLayout.jsx";
import socket, { parseRoomJoined } from "./socket";
import Hide from "./components/Hide.jsx";

const SESSION_KEY = "chat_websocket_session";

function getShareCodeFromUrl() {
  const match = window.location.pathname.match(/^\/r\/([A-Za-z0-9]{6,16})\/?$/);
  return match ? match[1] : null;
}

function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (o && typeof o.room === "string" && typeof o.name === "string") return o;
  } catch {
    /* ignore */
  }
  return null;
}

function saveSession(room, name) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ room, name }));
}

function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

export default function App() {
  const [shareCode, setShareCode] = useState(() => getShareCodeFromUrl());
  const [room, setRoom] = useState(null);
  const [availability, setAvailability] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [name, setName] = useState("");
  const [initialMessages, setInitialMessages] = useState([]);
  const [restoring, setRestoring] = useState(() => !getShareCodeFromUrl() && !!loadSession());

  useEffect(() => {
    const onPopState = () => {
      setShareCode(getShareCodeFromUrl());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const handleRoomJoined = ({
    roomId,
    availability: avail = null,
    expiresAt: exp = null,
    messages,
    name: displayName,
  }) => {
    setName(displayName);
    setRoom(roomId);
    setAvailability(avail);
    setExpiresAt(exp);
    setInitialMessages(messages ?? []);
    saveSession(roomId, displayName);
  };

  useEffect(() => {
    if (shareCode) return;
    const onConnect = () => console.log("Socket connected:", socket.id);
    const onErr = (err) => console.log("Socket error:", err.message);
    socket.on("connect", onConnect);
    socket.on("connect_error", onErr);
    return () => {
      socket.off("connect", onConnect);
      socket.off("connect_error", onErr);
    };
  }, [shareCode]);

  useEffect(() => {
    if (shareCode) return;
    const saved = loadSession();
    if (!saved) return;

    const join = () => {
      socket.emit("join-room", { password: saved.room, name: saved.name });
    };

    function teardownListeners() {
      socket.off("connect", join);
      socket.off("room-joined", onJoined);
      socket.off("error-message", onErr);
    }

    function onErr() {
      teardownListeners();
      clearSession();
      setRestoring(false);
    }

    function onJoined(payload) {
      teardownListeners();
      const parsed = parseRoomJoined(payload);
      setName(saved.name);
      setRoom(parsed.roomId);
      setAvailability(parsed.availability);
      setExpiresAt(parsed.expiresAt);
      setInitialMessages(parsed.messages);
      saveSession(parsed.roomId, saved.name);
      setRestoring(false);
    }

    socket.on("room-joined", onJoined);
    socket.on("error-message", onErr);
    socket.on("connect", join);

    if (socket.connected) join();

    return () => {
      teardownListeners();
    };
  }, [shareCode]);

  if (shareCode) {
    return (
      <AppLayout>
        <SharedRoomPage
          code={shareCode}
          onGoHome={() => {
            window.history.pushState({}, "", "/");
            setShareCode(null);
          }}
        />
      </AppLayout>
    );
  }

  if (restoring) {
    return (
      <AppLayout>
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-16">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
          <p className="mt-4 text-sm text-slate-600">Restoring your room…</p>
        </div>
      </AppLayout>
    );
  }

  if (!room) {
    return (
      <AppLayout>
        <Hide />
        <Home onRoomJoined={handleRoomJoined} />
      </AppLayout>
    );
  }

  // Active room: dedicated 100vh two-column workspace with zero outer page chrome
  return (
    <div className="h-screen w-screen overflow-hidden bg-gradient-to-tr from-slate-100 via-slate-50 to-indigo-50/50 text-slate-800 antialiased font-sans">
      <Chat
        key={room}
        room={room}
        name={name}
        availability={availability}
        expiresAt={expiresAt}
        initialMessages={initialMessages}
        onLeave={() => {
          socket.emit("leave-room", { password: room });
          clearSession();
          setRoom(null);
          setName("");
          setInitialMessages([]);
        }}
      />
    </div>
  );
}
