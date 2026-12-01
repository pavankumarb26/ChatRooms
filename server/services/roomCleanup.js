const Room = require("../models/roomSchema");
const Message = require("../models/messageSchema");
const Document = require("../models/documentSchema");
const ShareLink = require("../models/shareLinkSchema");
const { deleteFromCloudinary, isCloudinaryConfigured } = require("./cloudinaryService");

let cleanupRunning = false;

/**
 * Deletes a Document's Cloudinary asset (if applicable) and its DB record.
 * If Cloudinary deletion fails, marks pendingDeletion=true so it can be retried.
 */
async function safeDeleteDocument(doc) {
  if (!doc) return true;

  if (doc.storageProvider === "cloudinary" && doc.publicId) {
    if (!isCloudinaryConfigured()) {
      console.warn(
        `[Cleanup] Skipping Cloudinary delete for ${doc.publicId}: credentials not configured.`
      );
      await Document.findByIdAndUpdate(doc._id, { pendingDeletion: true });
      return false;
    }

    const res = await deleteFromCloudinary(doc.publicId, doc.resourceType || "raw");
    if (!res.ok) {
      console.error(
        `[Cleanup] Cloudinary delete failed for ${doc.publicId}: ${res.error}`
      );
      await Document.findByIdAndUpdate(doc._id, { pendingDeletion: true });
      return false;
    }
  }

  await Document.findByIdAndDelete(doc._id);
  return true;
}

/**
 * Idempotent, retryable cleanup of expired rooms and pending Cloudinary deletions.
 * Never deletes permanent rooms (availability === "permanent" or expiresAt === null).
 */
async function cleanupExpiredRooms(now = new Date()) {
  if (cleanupRunning) return { skipped: true };
  cleanupRunning = true;

  const summary = {
    roomsRemoved: 0,
    documentsRemoved: 0,
    pendingRetried: 0,
    errors: [],
  };

  try {
    // 1. Retry any pending Cloudinary deletions from previous runs
    const pendingDocs = await Document.find({ pendingDeletion: true });
    for (const doc of pendingDocs) {
      const ok = await safeDeleteDocument(doc);
      if (ok) summary.pendingRetried += 1;
    }

    // 2. Find expired non-permanent rooms
    const expiredRooms = await Room.find({
      availability: { $ne: "permanent" },
      expiresAt: { $ne: null, $lte: now },
    });

    for (const room of expiredRooms) {
      try {
        const roomId = room.password;
        const docs = await Document.find({ roomId });
        for (const doc of docs) {
          const ok = await safeDeleteDocument(doc);
          if (ok) summary.documentsRemoved += 1;
        }

        await Message.deleteMany({ roomId });
        await ShareLink.deleteMany({ roomId });
        await Room.deleteOne({ _id: room._id });
        summary.roomsRemoved += 1;
        console.log(`[Cleanup] Removed expired room "${roomId}"`);
      } catch (roomErr) {
        console.error(`[Cleanup] Error cleaning room ${room.password}:`, roomErr);
        summary.errors.push({ roomId: room.password, error: roomErr.message });
      }
    }
  } catch (err) {
    console.error("[Cleanup] Fatal cleanup error:", err);
    summary.errors.push({ error: err.message });
  } finally {
    cleanupRunning = false;
  }

  return summary;
}

function startCleanupScheduler(intervalMs = 5 * 60 * 1000) {
  const initialTimer = setTimeout(() => {
    cleanupExpiredRooms().catch((e) => console.error("[Cleanup] Startup run failed:", e));
  }, 10_000);
  if (typeof initialTimer.unref === "function") initialTimer.unref();

  const interval = setInterval(() => {
    cleanupExpiredRooms().catch((e) => console.error("[Cleanup] Scheduled run failed:", e));
  }, intervalMs);
  if (typeof interval.unref === "function") interval.unref();

  return () => {
    clearTimeout(initialTimer);
    clearInterval(interval);
  };
}

module.exports = {
  safeDeleteDocument,
  cleanupExpiredRooms,
  startCleanupScheduler,
};
