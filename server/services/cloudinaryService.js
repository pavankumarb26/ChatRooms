const { v2: cloudinary } = require("cloudinary");

const MAX_FILE_SIZE_MB = Number(process.env.MAX_FILE_SIZE_MB || 10);
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_FILES_PER_ROOM = Number(process.env.MAX_FILES_PER_ROOM || 50);
const MAX_ROOM_STORAGE_MB = Number(process.env.MAX_ROOM_STORAGE_MB || 100);
const MAX_ROOM_STORAGE_BYTES = MAX_ROOM_STORAGE_MB * 1024 * 1024;

const ALLOWED_IMAGE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
]);

const ALLOWED_PDF_MIME = new Set(["application/pdf"]);

const ALLOWED_AUDIO_MIME = new Set([
  "audio/webm",
  "audio/wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/ogg",
  "audio/mp4",
  "audio/m4a",
]);

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function configureCloudinary() {
  if (!isCloudinaryConfigured()) return false;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return true;
}

/**
 * Validates actual file magic bytes against declared extension/MIME type.
 * Prevents spoofed extensions (e.g., an executable renamed to .pdf or .png).
 */
function validateFileContent(buffer, mimeType, fileName = "") {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, error: "Uploaded file is empty." };
  }

  const ext = String(fileName).toLowerCase().split(".").pop() || "";
  const mime = String(mimeType || "").toLowerCase();

  // PDF validation: %PDF-
  if (ext === "pdf" || ALLOWED_PDF_MIME.has(mime)) {
    const header = buffer.subarray(0, 5).toString("ascii");
    if (header !== "%PDF-") {
      return {
        valid: false,
        error: "Invalid PDF file: file signature does not match PDF format.",
      };
    }
    return { valid: true, category: "pdf", resourceType: "raw" };
  }

  // Image validation
  if (
    ["png", "jpg", "jpeg", "gif", "webp"].includes(ext) ||
    ALLOWED_IMAGE_MIME.has(mime)
  ) {
    const isPng =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a;

    const isJpeg =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;

    const header6 = buffer.subarray(0, 6).toString("ascii");
    const isGif = header6 === "GIF87a" || header6 === "GIF89a";

    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP";

    if (!isPng && !isJpeg && !isGif && !isWebp) {
      return {
        valid: false,
        error: "Invalid image file: file content does not match PNG, JPEG, GIF, or WebP.",
      };
    }
    return { valid: true, category: "image", resourceType: "image" };
  }

  // Audio voice notes (WebM/WAV/MP3/OGG/M4A)
  if (
    ["webm", "wav", "mp3", "ogg", "m4a"].includes(ext) ||
    ALLOWED_AUDIO_MIME.has(mime)
  ) {
    return { valid: true, category: "audio", resourceType: "video" };
  }

  return {
    valid: false,
    error: "Unsupported file type. Only PDF and permitted images (PNG, JPG, GIF, WebP) are allowed.",
  };
}

async function uploadBufferToCloudinary(buffer, { roomId, fileName, resourceType }) {
  if (!configureCloudinary()) {
    const err = new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
    );
    err.code = "CLOUDINARY_NOT_CONFIGURED";
    throw err;
  }

  const safeFolder = `chatrooms/${String(roomId || "general").replace(/[^a-z0-9_-]/gi, "_")}`;

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: safeFolder,
        resource_type: resourceType || "raw",
        use_filename: true,
        unique_filename: true,
        filename_override: fileName,
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
}

async function deleteFromCloudinary(publicId, resourceType = "raw") {
  if (!publicId) return { ok: true, skipped: true };
  if (!configureCloudinary()) {
    return {
      ok: false,
      error: "Cloudinary credentials not configured",
    };
  }

  try {
    const res = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType || "raw",
      invalidate: true,
    });
    if (res?.result === "ok" || res?.result === "not found") {
      return { ok: true, result: res.result };
    }
    return { ok: false, error: `Unexpected Cloudinary result: ${res?.result}` };
  } catch (err) {
    return { ok: false, error: err.message || "Cloudinary deletion failed" };
  }
}

async function fetchCloudinaryDocument(doc) {
  const candidates = [];
  if (doc?.secureUrl) candidates.push(doc.secureUrl);

  if (configureCloudinary() && doc?.publicId) {
    const resourceType = doc.resourceType || "raw";
    const format = doc.cloudinaryFormat || "";
    try {
      candidates.push(
        cloudinary.utils.private_download_url(doc.publicId, format, {
          resource_type: resourceType,
          type: "upload",
          expires_at: Math.floor(Date.now() / 1000) + 300,
        })
      );
    } catch {
      /* ignore */
    }
    try {
      candidates.push(
        cloudinary.url(doc.publicId, {
          resource_type: resourceType,
          type: "upload",
          sign_url: true,
          secure: true,
        })
      );
    } catch {
      /* ignore */
    }
  }

  let lastStatus = 502;
  for (const url of candidates) {
    try {
      const upstream = await fetch(url);
      if (upstream.ok) {
        const arrayBuf = await upstream.arrayBuffer();
        return { ok: true, buffer: Buffer.from(arrayBuf) };
      }
      lastStatus = upstream.status;
      console.warn(
        `[Cloudinary Fetch] ${upstream.status} ${upstream.statusText} for ${doc.publicId || doc.fileName}`
      );
    } catch (err) {
      console.warn(`[Cloudinary Fetch] Network error:`, err.message);
    }
  }

  return { ok: false, status: lastStatus };
}

module.exports = {
  MAX_FILE_SIZE_MB,
  MAX_FILE_SIZE_BYTES,
  MAX_FILES_PER_ROOM,
  MAX_ROOM_STORAGE_MB,
  MAX_ROOM_STORAGE_BYTES,
  isCloudinaryConfigured,
  configureCloudinary,
  validateFileContent,
  uploadBufferToCloudinary,
  deleteFromCloudinary,
  fetchCloudinaryDocument,
};
