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

test("Upload validation rejects spoofed PDF and unsupported .exe/.zip", async () => {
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

  for (const [filename, mime, content] of [
    ["malware.exe", "application/x-msdownload", "MZ\x90\x00"],
    ["archive.zip", "application/zip", "PK\x03\x04"],
    ["fake.doc", "application/msword", "plain text pretending to be doc"],
    ["fake.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "not a zip"],
  ]) {
    const badFd = new FormData();
    badFd.append("room", activeRoomId);
    badFd.append("userName", "Student");
    badFd.append("file", new Blob([content], { type: mime }), filename);
    const badRes = await fetch(`${baseUrl}/api/upload`, {
      method: "POST",
      body: badFd,
    });
    assert.equal(badRes.status, 400);
  }
});

test("Upload rejects files exceeding MAX_FILE_SIZE_MB with 413", async () => {
  const { MAX_FILE_SIZE_BYTES } = require("../services/cloudinaryService");
  const oversized = Buffer.concat([
    Buffer.from("%PDF-1.4\n"),
    Buffer.alloc(MAX_FILE_SIZE_BYTES + 1024, 0x20),
  ]);
  const fd = new FormData();
  fd.append("room", activeRoomId);
  fd.append("userName", "Student");
  fd.append("file", new Blob([oversized], { type: "application/pdf" }), "too-large.pdf");

  const res = await fetch(`${baseUrl}/api/upload`, {
    method: "POST",
    body: fd,
  });
  assert.equal(res.status, 413);
  const data = await res.json();
  assert.match(data.error, /limit/i);
});

test("Uploads and downloads succeed for PDF, DOC, DOCX, CSV, and TXT", async () => {
  const { safeDeleteDocument } = require("../services/roomCleanup");
  const samples = [
    {
      fileName: "sample.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n", "ascii"),
    },
    {
      fileName: "sample.doc",
      mimeType: "application/msword",
      bytes: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]),
    },
    {
      fileName: "sample.docx",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      bytes: Buffer.concat([
        Buffer.from([0x50, 0x4b, 0x03, 0x04]),
        Buffer.from("word/document.xml[Content_Types].xml", "ascii"),
      ]),
    },
    {
      fileName: "sample.csv",
      mimeType: "text/csv",
      bytes: Buffer.from("id,name\n1,Alice\n2,Bob\n", "utf8"),
    },
    {
      fileName: "sample.txt",
      mimeType: "text/plain",
      bytes: Buffer.from("Experiment 1: Bubble Sort\n", "utf8"),
    },
    {
      fileName: "sample.png",
      mimeType: "image/png",
      bytes: Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
        0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
        0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
        0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
        0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
        0x42, 0x60, 0x82,
      ]),
    },
  ];

  const createdDocIds = [];
  try {
    for (const sample of samples) {
      const fd = new FormData();
      fd.append("room", activeRoomId);
      fd.append("userName", "Student");
      fd.append(
        "file",
        new Blob([sample.bytes], { type: sample.mimeType }),
        sample.fileName
      );

      const uploadRes = await fetch(`${baseUrl}/api/upload`, {
        method: "POST",
        body: fd,
      });
      assert.equal(uploadRes.status, 200, `Upload failed for ${sample.fileName}`);
      const uploadJson = await uploadRes.json();
      assert.equal(uploadJson.ok, true);
      assert.equal(uploadJson.document.fileName, sample.fileName);
      assert.equal(uploadJson.document.mimeType, sample.mimeType);
      createdDocIds.push(uploadJson.document._id);

      const dlRes = await fetch(
        `${baseUrl}/api/files/${uploadJson.document._id}?original=${encodeURIComponent(
          sample.fileName
        )}`
      );
      assert.equal(dlRes.status, 200, `Download failed for ${sample.fileName}`);
      assert.match(dlRes.headers.get("content-type") || "", new RegExp(sample.mimeType.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match(dlRes.headers.get("content-disposition") || "", /attachment/);
      const dlBuf = Buffer.from(await dlRes.arrayBuffer());
      assert.equal(dlBuf.length, sample.bytes.length);
    }
  } finally {
    for (const id of createdDocIds) {
      const doc = await Document.findById(id);
      if (doc) await safeDeleteDocument(doc);
      await Message.deleteMany({ documentId: id });
    }
  }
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
