const crypto = require("crypto");
const ShareLink = require("../models/shareLinkSchema");
const Room = require("../models/roomSchema");
const Message = require("../models/messageSchema");
const { isRoomExpired } = require("../utils/roomAvailability");

const CODE_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const CODE_LENGTH = 8;

const LINK_DURATIONS_MS = {
  "1h": 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
};

function generateShortCode(length = CODE_LENGTH) {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function normalizeDuration(duration) {
  const key = String(duration || "24h").trim().toLowerCase();
  if (key in LINK_DURATIONS_MS) return key;
  return null;
}

async function createUniqueShareLink({ roomId, duration, createdBy = "Anonymous" }) {
  const cleanRoom = String(roomId || "").trim().toLowerCase();
  const durKey = normalizeDuration(duration);
  if (!durKey) {
    const err = new Error("Invalid link duration. Choose 1h, 24h, or 7d.");
    err.status = 400;
    throw err;
  }

  const room = await Room.findOne({ password: cleanRoom });
  if (!room || isRoomExpired(room)) {
    const err = new Error("Room not found or has expired.");
    err.status = 404;
    throw err;
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + LINK_DURATIONS_MS[durKey]);

  let code = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = generateShortCode();
    const existing = await ShareLink.exists({ code: candidate });
    if (!existing) {
      code = candidate;
      break;
    }
  }
  if (!code) {
    const err = new Error("Could not generate unique sharing code. Please retry.");
    err.status = 500;
    throw err;
  }

  const link = await ShareLink.create({
    code,
    roomId: cleanRoom,
    duration: durKey,
    createdBy: String(createdBy || "Anonymous").trim().slice(0, 60) || "Anonymous",
    createdAt: now,
    expiresAt,
    revokedAt: null,
  });

  return link;
}

async function resolveShareLink(code, now = new Date()) {
  const cleanCode = String(code || "").trim();
  if (!/^[A-Za-z0-9]{6,16}$/.test(cleanCode)) {
    return { ok: false, status: 404, error: "Invalid sharing link." };
  }

  const link = await ShareLink.findOne({ code: cleanCode });
  if (!link) {
    return { ok: false, status: 404, error: "Sharing link not found." };
  }
  if (link.revokedAt) {
    return { ok: false, status: 410, error: "This sharing link has been revoked." };
  }
  if (new Date(link.expiresAt).getTime() <= now.getTime()) {
    return { ok: false, status: 410, error: "This sharing link has expired." };
  }

  const room = await Room.findOne({ password: link.roomId });
  if (!room || isRoomExpired(room, now)) {
    return { ok: false, status: 410, error: "The room for this link has expired or no longer exists." };
  }

  await ShareLink.updateOne({ _id: link._id }, { $inc: { accessCount: 1 } });

  const messagesRaw = await Message.find({ roomId: link.roomId })
    .sort({ createdAt: 1 })
    .populate("documentId", "fileName mimeType fileSize storageProvider secureUrl uploadDate")
    .lean();

  const messages = messagesRaw.map((m) => ({
    _id: String(m._id),
    name: m.name,
    message: m.message,
    kind: m.kind,
    isQuestion: Boolean(m.isQuestion),
    isPinned: Boolean(m.isPinned),
    pinnedBy: m.pinnedBy || null,
    pinnedAt: m.pinnedAt || null,
    createdAt: m.createdAt,
    document: m.documentId
      ? {
          _id: String(m.documentId._id),
          fileName: m.documentId.fileName,
          mimeType: m.documentId.mimeType,
          fileSize: m.documentId.fileSize,
          storageProvider: m.documentId.storageProvider || "mongo",
        }
      : null,
  }));

  return {
    ok: true,
    data: {
      code: link.code,
      duration: link.duration,
      linkExpiresAt: link.expiresAt,
      roomAvailability: room.availability || "1d",
      roomExpiresAt: room.expiresAt || null,
      roomCreatedAt: room.createdAt,
      messages,
    },
  };
}

module.exports = {
  LINK_DURATIONS_MS,
  generateShortCode,
  normalizeDuration,
  createUniqueShareLink,
  resolveShareLink,
};
