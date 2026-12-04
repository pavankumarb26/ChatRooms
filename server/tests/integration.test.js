const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "../.env") });

const mongoose = require("mongoose");
const { app, server } = require("../app");
const Room = require("../models/roomSchema");
const Message = require("../models/messageSchema");
const Document = require("../models/documentSchema");
const ShareLink = require("../models/shareLinkSchema");
const { cleanupExpiredRooms } = require("../services/roomCleanup");

const runPrefix = `test-${Date.now()}`;
const activeRoomId = `${runPrefix}-active`;
const expiredRoomId = `${runPrefix}-expired`;
const permRoomId = `${runPrefix}-perm`;

let baseUrl = "";

test.before(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  const roomIds = [activeRoomId, expiredRoomId, permRoomId];
  await Document.deleteMany({ roomId: { $in: roomIds } });
  await Message.deleteMany({ roomId: { $in: roomIds } });
  await ShareLink.deleteMany({ roomId: { $in: roomIds } });
  await Room.deleteMany({ password: { $in: roomIds } });
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
});

test("GET /api/health returns ok", async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(typeof data.cloudinaryConfigured, "boolean");
});

test("Room expiry & cleanup removes expired room but preserves permanent and active rooms", async () => {
  const now = new Date();
  await Room.create({
    password: activeRoomId,
    availability: "10d",
    expiresAt: new Date(now.getTime() + 10 * 86400_000),
  });
  await Room.create({
    password: permRoomId,
    availability: "permanent",
    expiresAt: null,
  });
  await Room.create({
    password: expiredRoomId,
    availability: "1d",
    expiresAt: new Date(now.getTime() - 60_000),
  });
  await Message.create({
    roomId: expiredRoomId,
    name: "Tester",
    message: "Expired msg",
    kind: "text",
  });

  const summary = await cleanupExpiredRooms(now);
  assert.ok(summary.roomsRemoved >= 1);

  assert.equal(await Room.findOne({ password: expiredRoomId }), null);
  assert.equal(await Message.countDocuments({ roomId: expiredRoomId }), 0);
  assert.ok(await Room.findOne({ password: activeRoomId }));
  assert.ok(await Room.findOne({ password: permRoomId }));
});

test("Share links: create, access, revoke, and independent expiration", async () => {
  await Message.create({
    roomId: activeRoomId,
    name: "Prof",
    message: "Write a C program for binary search.",
    kind: "text",
    isQuestion: true,
    isPinned: true,
  });

  // Create 24h share link
  const createRes = await fetch(`${baseUrl}/api/rooms/${activeRoomId}/share`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ duration: "24h", createdBy: "Prof" }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.ok, true);
  assert.match(created.link.code, /^[A-Za-z0-9]{8}$/);

  const code = created.link.code;

  // Access valid link
  const getRes = await fetch(`${baseUrl}/api/share/${code}`);
  assert.equal(getRes.status, 200);
  const shared = await getRes.json();
  assert.equal(shared.ok, true);
  assert.equal(shared.room.messages.length, 1);
  assert.equal(shared.room.password, undefined);

  // Room details endpoint returns accurate availability and expiresAt
  const roomRes = await fetch(`${baseUrl}/api/rooms/${activeRoomId}`);
  assert.equal(roomRes.status, 200);
  const roomDetails = await roomRes.json();
  assert.equal(roomDetails.ok, true);
  assert.equal(roomDetails.room.availability, "10d");
  assert.ok(roomDetails.room.expiresAt);

  const permRes = await fetch(`${baseUrl}/api/rooms/${permRoomId}`);
  assert.equal(permRes.status, 200);
  const permDetails = await permRes.json();
  assert.equal(permDetails.room.availability, "permanent");
  assert.equal(permDetails.room.expiresAt, null);

  // Revoke link
  const revRes = await fetch(`${baseUrl}/api/rooms/${activeRoomId}/share/${code}`, {
    method: "DELETE",
  });
  assert.equal(revRes.status, 200);

  // Revoked link must be rejected
  const afterRevRes = await fetch(`${baseUrl}/api/share/${code}`);
  assert.equal(afterRevRes.status, 410);
});

test("Upload validation rejects spoofed PDF signature", async () => {
  const fd = new FormData();
  fd.append("room", activeRoomId);
  fd.append("userName", "Student");
  fd.append(
    "file",
    new Blob(["MZ_NOT_A_REAL_PDF"], { type: "application/pdf" }),
    "spoofed.pdf"
  );

  const res = await fetch(`${baseUrl}/api/upload`, {
    method: "POST",
    body: fd,
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.match(data.error, /Invalid PDF/i);
});

test("Socket.IO connects, creates/joins a 1-day room, and exchanges a real-time message", async () => {
  const { io: ioClient } = require("../../client/node_modules/socket.io-client");
  const socketRoom = `${runPrefix}-sock`;
  const client = ioClient(baseUrl, {
    path: "/socket.io",
    transports: ["websocket", "polling"],
    forceNew: true,
  });

  try {
    await new Promise((resolve, reject) => {
      client.once("connect", resolve);
      client.once("connect_error", reject);
    });

    await new Promise((resolve, reject) => {
      client.once("room-created", resolve);
      client.once("error-message", (m) => reject(new Error(m)));
      client.emit("create-room", {
        password: socketRoom,
        availability: "1d",
        ownerName: "SocketTester",
      });
    });

    const joined = await new Promise((resolve, reject) => {
      client.once("room-joined", resolve);
      client.once("error-message", (m) => reject(new Error(m)));
      client.emit("join-room", { password: socketRoom, name: "SocketTester" });
    });

    assert.equal(joined.roomId, socketRoom);
    assert.equal(joined.availability, "1d");
    assert.ok(joined.expiresAt);

    const received = await new Promise((resolve, reject) => {
      client.once("chat-message", resolve);
      client.once("error-message", (m) => reject(new Error(m)));
      client.emit("message", {
        password: socketRoom,
        message: "Hello from Socket.IO test!",
      });
    });

    assert.equal(received.message, "Hello from Socket.IO test!");
    assert.equal(received.name, "SocketTester");
  } finally {
    client.disconnect();
    await Message.deleteMany({ roomId: socketRoom });
    await Room.deleteMany({ password: socketRoom });
  }
});
