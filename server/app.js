const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const multer = require("multer");
const rateLimit = require("express-rate-limit");
const connectDB = require("./config/db.js");
const Room = require("./models/roomSchema");
const Message = require("./models/messageSchema");
const Document = require("./models/documentSchema");
const ShareLink = require("./models/shareLinkSchema");
const {
  normalizeAvailability,
  computeExpiresAt,
  isRoomExpired,
} = require("./utils/roomAvailability");
const {
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  MAX_FILES_PER_ROOM,
  MAX_ROOM_STORAGE_BYTES,
  MAX_ROOM_STORAGE_MB,
  isCloudinaryConfigured,
  validateFileContent,
  uploadBufferToCloudinary,
  deleteFromCloudinary,
  fetchCloudinaryDocument,
} = require("./services/cloudinaryService");
const {
  safeDeleteDocument,
  cleanupExpiredRooms,
  startCleanupScheduler,
} = require("./services/roomCleanup");
const {
  createUniqueShareLink,
  resolveShareLink,
} = require("./services/shareLinkService");

dotenv.config();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    const ok = /\.(pdf|doc|docx|xls|xlsx|csv|txt|png|jpe?g|gif|webp|webm|wav|mp3|ogg|m4a)$/i.test(
      file.originalname || ""
    );
    if (ok) cb(null, true);
    else {
      cb(
        new Error(
          "Only PDF, Word (.doc, .docx), Excel (.xls, .xlsx), CSV, TXT, permitted images (PNG, JPG, GIF, WebP), and audio notes are allowed."
        )
      );
    }
  },
});

function handleMulterUpload(req, res, next) {
  upload.single("file")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res
          .status(413)
          .json({ error: `File exceeds the ${MAX_FILE_SIZE_MB} MB limit.` });
      }
      return res.status(400).json({ error: err.message || "Upload failed" });
    }
    next();
  });
}

const app = express();
app.set("trust proxy", 1);

const normalizeOrigin = (url) => String(url || "").trim().replace(/\/+$/, "");

const defaultOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://chatspacy.vercel.app",
  "https://chatrooms-2-0up1.onrender.com",
];
const envOriginSources = [
  process.env.FRONTEND_URL,
  process.env.ALLOWED_ORIGINS,
]
  .filter(Boolean)
  .flatMap((val) => val.split(","))
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = new Set([
  ...defaultOrigins.map(normalizeOrigin),
  ...envOriginSources,
]);

const corsOptions = {
  origin(origin, cb) {
    if (!origin) return cb(null, true);
    const normalized = normalizeOrigin(origin);
    if (allowedOrigins.has(normalized)) return cb(null, true);
    return cb(null, false);
  },
  credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json());

// Rate limiters
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many uploads. Please wait a few minutes and try again." },
});

const shareCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many share link requests. Please try again later." },
});

const shareAccessLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests to shared links. Please try again later." },
});

app.get("/", (req, res) => {
  res.status(200).json({
    message: "Chatrooms Backend is Running 🚀",
    status: "OK"
  });
});

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    cloudinaryConfigured: isCloudinaryConfigured(),
    maxFileSizeMb: MAX_FILE_SIZE_MB,
    timestamp: new Date().toISOString(),
  });
});

async function streamDocumentResponse(doc, req, res) {
  const wantsDownload = "original" in req.query;
  const safeName = String(doc.fileName || "file").replace(/["\r\n]/g, "_");
  const disposition = `${wantsDownload ? "attachment" : "inline"}; filename="${safeName}"`;

  if (doc.storageProvider === "cloudinary" && (doc.secureUrl || doc.publicId)) {
    const fetched = await fetchCloudinaryDocument(doc);
    if (!fetched.ok) {
      return res.status(502).send("Failed to retrieve file from storage.");
    }
    const buf = fetched.buffer;
    res.set({
      "Content-Type": doc.mimeType || "application/octet-stream",
      "Content-Length": buf.length,
      "Content-Disposition": disposition,
      "X-Content-Type-Options": "nosniff",
    });
    return res.end(buf);
  }

  if (doc.fileData) {
    const fileBuffer = Buffer.isBuffer(doc.fileData)
      ? doc.fileData
      : Buffer.from(doc.fileData);
    res.set({
      "Content-Type": doc.mimeType || "application/pdf",
      "Content-Length": fileBuffer.length,
      "Content-Disposition": disposition,
      "X-Content-Type-Options": "nosniff",
    });
    return res.end(fileBuffer);
  }

  return res.status(404).send("File content unavailable.");
}

app.post("/api/upload", uploadLimiter, handleMulterUpload, async (req, res) => {
  let uploadedPublicId = null;
  let uploadedResourceType = "raw";

  try {
    const roomRaw = req.body.room?.trim().toLowerCase();
    const userName = (req.body.userName || "").trim() || "Anonymous";
    if (!req.file || !roomRaw) {
      return res.status(400).json({ error: "Room and file are required" });
    }

    const roomDoc = await Room.findOne({ password: roomRaw });
    if (!roomDoc) {
      return res.status(404).json({ error: "Room not found" });
    }
    if (isRoomExpired(roomDoc)) {
      return res.status(410).json({ error: "This room has expired." });
    }

    // Validate actual file signature / magic bytes
    const contentCheck = validateFileContent(
      req.file.buffer,
      req.file.mimetype,
      req.file.originalname
    );
    if (!contentCheck.valid) {
      return res.status(400).json({ error: contentCheck.error });
    }

    // Enforce per-room storage & file count limits (especially important for permanent rooms)
    const existingDocs = await Document.find({ roomId: roomRaw }, "fileSize").lean();
    if (existingDocs.length >= MAX_FILES_PER_ROOM) {
      return res.status(400).json({
        error: `Room file limit reached (${MAX_FILES_PER_ROOM} files max). Delete old files before uploading more.`,
      });
    }
    const usedBytes = existingDocs.reduce((sum, d) => sum + (d.fileSize || 0), 0);
    if (usedBytes + req.file.size > MAX_ROOM_STORAGE_BYTES) {
      return res.status(400).json({
        error: `Room storage limit (${MAX_ROOM_STORAGE_MB} MB) exceeded.`,
      });
    }

    const caption = (req.body.caption || "").trim();
    const displayMessage = caption || `📎 ${req.file.originalname}`;

    let docPayload = {
      roomId: roomRaw,
      title: req.file.originalname,
      fileName: req.file.originalname,
      fileSize: req.file.size,
      mimeType: contentCheck.resolvedMimeType || req.file.mimetype || "application/octet-stream",
      uploadedBy: userName,
      status: "ready",
      uploadDate: new Date(),
    };

    if (isCloudinaryConfigured()) {
      const cloudRes = await uploadBufferToCloudinary(req.file.buffer, {
        roomId: roomRaw,
        fileName: req.file.originalname,
        resourceType: contentCheck.resourceType,
      });
      uploadedPublicId = cloudRes.public_id;
      uploadedResourceType = cloudRes.resource_type || contentCheck.resourceType;

      docPayload = {
        ...docPayload,
        storageProvider: "cloudinary",
        publicId: cloudRes.public_id,
        secureUrl: cloudRes.secure_url,
        resourceType: uploadedResourceType,
        cloudinaryFormat: cloudRes.format || null,
        filePath: cloudRes.secure_url,
      };
    } else if (process.env.REQUIRE_CLOUDINARY === "true") {
      return res.status(503).json({
        error: "File storage service (Cloudinary) is not configured on the server.",
      });
    } else {
      console.warn(
        "[Upload] Cloudinary credentials not set; falling back to MongoDB buffer storage."
      );
      docPayload = {
        ...docPayload,
        storageProvider: "mongo",
        filePath: `mongo:${req.file.originalname}`,
        fileData: req.file.buffer,
      };
    }

    const document = await Document.create(docPayload);

    const newMessage = await Message.create({
      roomId: roomRaw,
      name: userName,
      message: displayMessage,
      kind: "file",
      documentId: document._id,
    });

    const plain = {
      ...newMessage.toObject(),
      document: {
        _id: document._id,
        fileName: document.fileName,
        mimeType: document.mimeType,
        fileSize: document.fileSize,
        storageProvider: document.storageProvider,
      },
    };
    io.to(roomRaw).emit("chat-message", plain);
    return res.json({ ok: true, document: plain.document });
  } catch (e) {
    // Compensating cleanup to avoid orphaned Cloudinary files
    if (uploadedPublicId) {
      await deleteFromCloudinary(uploadedPublicId, uploadedResourceType).catch(() => { });
    }
    console.error("[Upload] Error:", e);
    return res.status(500).json({ error: e.message || "Upload failed" });
  }
});

app.get("/api/files/:documentId", async (req, res) => {
  try {
    const doc = await Document.findById(req.params.documentId);
    if (!doc) {
      return res.status(404).send("File not found");
    }

    const roomDoc = await Room.findOne({ password: doc.roomId });
    if (roomDoc && isRoomExpired(roomDoc)) {
      return res.status(410).send("This room has expired.");
    }

    return await streamDocumentResponse(doc, req, res);
  } catch (err) {
    console.error("[Files GET]", err);
    return res.status(500).send("Error loading file");
  }
});

app.delete("/api/files/:documentId", async (req, res) => {
  try {
    const roomRaw = (req.body?.room || req.query?.room || "").trim().toLowerCase();
    const requester = (req.body?.userName || req.query?.userName || "").trim();
    if (!roomRaw || !requester) {
      return res.status(400).json({ error: "Room and userName are required." });
    }

    const doc = await Document.findById(req.params.documentId);
    if (!doc || doc.roomId !== roomRaw) {
      return res.status(404).json({ error: "File not found in this room." });
    }

    const linkedMsg = await Message.findOne({ documentId: doc._id, roomId: roomRaw });
    const owner = (doc.uploadedBy || linkedMsg?.name || "").trim();
    if (owner && owner !== requester) {
      return res
        .status(403)
        .json({ error: "You can only delete files you uploaded." });
    }

    await safeDeleteDocument(doc);
    if (linkedMsg) {
      await Message.findByIdAndDelete(linkedMsg._id);
      io.to(roomRaw).emit("message-deleted", {
        messageId: String(linkedMsg._id),
      });
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("[Files DELETE]", err);
    return res.status(500).json({ error: "Could not delete file." });
  }
});

// Room details endpoint (availability & expiry metadata)
app.get("/api/rooms/:roomId", async (req, res) => {
  try {
    const roomId = String(req.params.roomId || "").trim().toLowerCase();
    const room = await Room.findOne({ password: roomId })
      .select("password availability expiresAt createdAt")
      .lean();
    if (!room) {
      return res.status(404).json({ error: "Room not found." });
    }
    if (isRoomExpired(room)) {
      return res.status(410).json({ error: "This room has expired." });
    }
    return res.json({
      ok: true,
      room: {
        roomId: room.password,
        availability: room.availability || "1d",
        expiresAt: room.expiresAt || null,
        createdAt: room.createdAt,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: "Could not load room details." });
  }
});

// Share link management endpoints (authorized by room password)
app.post("/api/rooms/:roomId/share", shareCreateLimiter, async (req, res) => {
  try {
    const roomId = String(req.params.roomId || "").trim().toLowerCase();
    const { duration, createdBy } = req.body || {};
    const link = await createUniqueShareLink({
      roomId,
      duration: duration || "24h",
      createdBy: createdBy || "Anonymous",
    });

    return res.status(201).json({
      ok: true,
      link: {
        code: link.code,
        duration: link.duration,
        createdBy: link.createdBy,
        createdAt: link.createdAt,
        expiresAt: link.expiresAt,
        revokedAt: link.revokedAt,
      },
    });
  } catch (err) {
    return res
      .status(err.status || 500)
      .json({ error: err.message || "Could not create sharing link." });
  }
});

app.get("/api/rooms/:roomId/share", async (req, res) => {
  try {
    const roomId = String(req.params.roomId || "").trim().toLowerCase();
    const room = await Room.findOne({ password: roomId });
    if (!room || isRoomExpired(room)) {
      return res.status(404).json({ error: "Room not found or has expired." });
    }

    const links = await ShareLink.find({ roomId })
      .sort({ createdAt: -1 })
      .limit(20)
      .select("code duration createdBy createdAt expiresAt revokedAt accessCount")
      .lean();

    return res.json({ ok: true, links });
  } catch (err) {
    return res.status(500).json({ error: "Could not load sharing links." });
  }
});

app.delete("/api/rooms/:roomId/share/:code", async (req, res) => {
  try {
    const roomId = String(req.params.roomId || "").trim().toLowerCase();
    const code = String(req.params.code || "").trim();
    const link = await ShareLink.findOne({ roomId, code });
    if (!link) {
      return res.status(404).json({ error: "Sharing link not found." });
    }
    if (!link.revokedAt) {
      link.revokedAt = new Date();
      await link.save();
    }
    return res.json({ ok: true, revokedAt: link.revokedAt });
  } catch (err) {
    return res.status(500).json({ error: "Could not revoke sharing link." });
  }
});

// Public read-only shared room access
app.get("/api/share/:code", shareAccessLimiter, async (req, res) => {
  try {
    const result = await resolveShareLink(req.params.code);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json({ ok: true, room: result.data });
  } catch (err) {
    console.error("[Share GET]", err);
    return res.status(500).json({ error: "Could not load shared room." });
  }
});

app.get("/api/share/:code/files/:documentId", shareAccessLimiter, async (req, res) => {
  try {
    const cleanCode = String(req.params.code || "").trim();
    const link = await ShareLink.findOne({ code: cleanCode });
    const now = new Date();
    if (
      !link ||
      link.revokedAt ||
      new Date(link.expiresAt).getTime() <= now.getTime()
    ) {
      return res.status(410).send("Sharing link is invalid, revoked, or expired.");
    }

    const room = await Room.findOne({ password: link.roomId });
    if (!room || isRoomExpired(room, now)) {
      return res.status(410).send("This room has expired.");
    }

    const doc = await Document.findById(req.params.documentId);
    if (!doc || doc.roomId !== link.roomId) {
      return res.status(404).send("File not found in this shared room.");
    }

    return await streamDocumentResponse(doc, req, res);
  } catch (err) {
    console.error("[Share File GET]", err);
    return res.status(500).send("Error loading shared file.");
  }
});

const server = require("http").createServer(app);
const io = require("socket.io")(server, {
  path: "/socket.io",
  cors: {
    origin: [...allowedOrigins],
    methods: ["GET", "POST"],
    credentials: true,
  },
});

let socketsConnected = new Set();
const users = {};

async function emitRoomUsers(room) {
  const clean = String(room || "").trim().toLowerCase();
  if (!clean) return;
  try {
    const sockets = await io.in(clean).fetchSockets();
    const roomUsers = sockets.map((s) => ({
      name: s.data.displayName || "Anonymous",
      tabId: String(s.id).slice(-4),
    }));
    io.to(clean).emit("active-users", roomUsers);
  } catch (err) {
    console.log("emitRoomUsers:", err);
  }
}

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);
  socketsConnected.add(socket.id);
  io.emit("clients-total", socketsConnected.size);

  socket.on("disconnect", async () => {
    console.log("User disconnected:", socket.id);
    const roomsToRefresh = [...socket.rooms].filter((r) => r !== socket.id);
    socketsConnected.delete(socket.id);
    delete users[socket.id];
    delete socket.data.displayName;
    delete socket.data.tabFocused;
    io.emit("clients-total", socketsConnected.size);
    for (const r of roomsToRefresh) {
      await emitRoomUsers(r);
    }
  });

  socket.on("leave-room", async ({ password }) => {
    const cleanPass = password?.trim().toLowerCase();
    if (!cleanPass) return;
    socket.leave(cleanPass);
    delete users[socket.id];
    delete socket.data.displayName;
    delete socket.data.tabFocused;
    await emitRoomUsers(cleanPass);
  });

  socket.on("request-active-users", async ({ password }) => {
    const cleanPass = password?.trim().toLowerCase();
    if (!cleanPass || !socket.rooms.has(cleanPass)) return;
    await emitRoomUsers(cleanPass);
  });

  socket.on("create-room", async ({ password, availability, ownerName }) => {
    try {
      if (!password || !String(password).trim()) {
        socket.emit("error-message", "Password is required");
        return;
      }
      const cleanPass = String(password).trim().toLowerCase();
      const availKey = normalizeAvailability(availability || "1d");
      if (!availKey) {
        socket.emit(
          "error-message",
          "Invalid availability. Choose 1 Day, 10 Days, 30 Days, or Permanent."
        );
        return;
      }

      const existing = await Room.findOne({ password: cleanPass });
      if (existing) {
        if (isRoomExpired(existing)) {
          await cleanupExpiredRooms();
        } else {
          socket.emit(
            "error-message",
            "A room with this password already exists. Choose a different password."
          );
          return;
        }
      }

      const now = new Date();
      const expiresAt = computeExpiresAt(availKey, now);
      await Room.create({
        password: cleanPass,
        availability: availKey,
        expiresAt,
        ownerName: String(ownerName || "").trim(),
        createdAt: now,
      });

      socket.emit("room-created", cleanPass);
    } catch (err) {
      console.log("Create Room Error:", err);
      socket.emit("error-message", "Server error: " + err.message);
    }
  });

  socket.on("join-room", async ({ password, name }) => {
    try {
      if (!password) return;
      const cleanPass = password.trim().toLowerCase();
      const room = await Room.findOne({ password: cleanPass });
      if (!room) {
        socket.emit(
          "error-message",
          "No room matches this password. Check the password or create a new room."
        );
        return;
      }

      if (isRoomExpired(room)) {
        socket.emit(
          "error-message",
          "This room has expired and is no longer accessible."
        );
        return;
      }

      const displayName = name?.trim() || "Anonymous";
      socket.data.displayName = displayName;
      socket.data.tabFocused = true;
      users[socket.id] = { name: displayName, room: cleanPass };

      for (const r of [...socket.rooms]) {
        if (r !== socket.id) socket.leave(r);
      }

      socket.join(cleanPass);
      await emitRoomUsers(cleanPass);

      // Clean up any stale messages from an earlier room that used the same password
      const staleMsgs = await Message.find({
        roomId: cleanPass,
        createdAt: { $lt: room.createdAt },
      }).lean();

      const staleDocIds = staleMsgs
        .filter((m) => m.documentId)
        .map((m) => m.documentId);

      if (staleDocIds.length > 0) {
        const staleDocs = await Document.find({ _id: { $in: staleDocIds } });
        for (const d of staleDocs) {
          await safeDeleteDocument(d);
        }
      }

      await Message.deleteMany({
        roomId: cleanPass,
        createdAt: { $lt: room.createdAt },
      });

      const messagesRaw = await Message.find({ roomId: cleanPass })
        .sort({ createdAt: 1 })
        .populate("documentId", "fileName mimeType fileSize storageProvider")
        .lean();

      const messages = messagesRaw.map((m) => ({
        ...m,
        isQuestion: Boolean(m.isQuestion),
        isPinned: Boolean(m.isPinned),
        document: m.documentId
          ? {
            _id: m.documentId._id,
            fileName: m.documentId.fileName,
            mimeType: m.documentId.mimeType,
            fileSize: m.documentId.fileSize,
            storageProvider: m.documentId.storageProvider || "mongo",
          }
          : null,
      }));

      socket.emit("room-joined", {
        roomId: cleanPass,
        availability: room.availability || "1d",
        expiresAt: room.expiresAt || null,
        messages,
      });
    } catch (err) {
      console.log("Join Room Error:", err);
      socket.emit("error-message", "Server error: " + err.message);
    }
  });

  socket.on("message", async ({ password, message, isQuestion }) => {
    try {
      const cleanPass = password?.trim().toLowerCase();
      const senderName = socket.data.displayName || users[socket.id]?.name;

      if (!cleanPass || message == null || String(message).trim() === "") return;
      if (!senderName) {
        socket.emit("error-message", "User not identified. Please rejoin.");
        return;
      }
      if (!socket.rooms.has(cleanPass)) {
        socket.emit("error-message", "Join the room before sending messages.");
        return;
      }

      const room = await Room.findOne({ password: cleanPass });
      if (!room || isRoomExpired(room)) {
        socket.emit("error-message", "This room has expired.");
        return;
      }

      // Preserve leading indentation for pasted code
      const text = String(message).replace(/\r\n/g, "\n");

      const newMessage = await Message.create({
        roomId: cleanPass,
        name: senderName,
        message: text,
        kind: "text",
        isQuestion: Boolean(isQuestion),
      });

      io.to(cleanPass).emit("chat-message", newMessage.toObject());
    } catch (err) {
      console.log("Message Error:", err);
      socket.emit("error-message", "Server error: " + err.message);
    }
  });

  socket.on("toggle-pin", async ({ password, messageId }) => {
    try {
      const cleanPass = password?.trim().toLowerCase();
      const requester = (
        socket.data.displayName ||
        users[socket.id]?.name ||
        ""
      ).trim();
      if (!cleanPass || !messageId || !requester) return;
      if (!socket.rooms.has(cleanPass)) {
        socket.emit("error-message", "Join the room first.");
        return;
      }

      const room = await Room.findOne({ password: cleanPass });
      if (!room || isRoomExpired(room)) {
        socket.emit("error-message", "This room has expired.");
        return;
      }

      const msg = await Message.findById(messageId);
      if (!msg || msg.roomId !== cleanPass) {
        socket.emit("error-message", "Message not found.");
        return;
      }

      msg.isPinned = !msg.isPinned;
      msg.pinnedBy = msg.isPinned ? requester : null;
      msg.pinnedAt = msg.isPinned ? new Date() : null;
      await msg.save();

      io.to(cleanPass).emit("message-updated", {
        messageId: String(msg._id),
        isPinned: msg.isPinned,
        pinnedBy: msg.pinnedBy,
        pinnedAt: msg.pinnedAt,
      });
    } catch (err) {
      console.log("Toggle pin error:", err);
      socket.emit("error-message", "Could not update pin status.");
    }
  });

  socket.on("draw", ({ password, drawData }) => {
    const cleanPass = password?.trim().toLowerCase();
    if (!cleanPass) return;
    socket.to(cleanPass).emit("draw", drawData);
  });

  socket.on("clear-canvas", ({ password }) => {
    const cleanPass = password?.trim().toLowerCase();
    if (!cleanPass) return;
    socket.to(cleanPass).emit("clear-canvas");
  });

  socket.on("feedback", ({ password, feedback }) => {
    const cleanPass = password?.trim().toLowerCase();
    if (!cleanPass) return;
    socket.to(cleanPass).emit("feedback", { feedback });
  });

  socket.on("delete-message", async ({ password, messageId }) => {
    try {
      const cleanPass = password?.trim().toLowerCase();
      const requester = (
        socket.data.displayName ||
        users[socket.id]?.name ||
        ""
      ).trim();
      if (!cleanPass || !messageId || !requester) return;
      if (!socket.rooms.has(cleanPass)) {
        socket.emit("delete-failed", "Join the room first.");
        return;
      }

      const msg = await Message.findById(messageId);
      if (!msg || msg.roomId !== cleanPass) {
        socket.emit("delete-failed", "Message not found.");
        return;
      }

      if (String(msg.name || "").trim() !== requester) {
        socket.emit("delete-failed", "You can only delete messages you sent.");
        return;
      }

      if (msg.documentId) {
        const doc = await Document.findById(msg.documentId);
        if (doc) await safeDeleteDocument(doc);
      }
      await Message.findByIdAndDelete(messageId);

      io.to(cleanPass).emit("message-deleted", {
        messageId: String(messageId),
      });
    } catch (err) {
      console.log("Delete message:", err);
      socket.emit("delete-failed", "Could not delete message.");
    }
  });
});

if (require.main === module) {
  connectDB().then(() => {
    const port = process.env.PORT || 5000;
    server.listen(port, "0.0.0.0", () => {
      console.log(`Server running on port ${port}...`);
      startCleanupScheduler();
    });
  });
}

module.exports = { app, server, io };
