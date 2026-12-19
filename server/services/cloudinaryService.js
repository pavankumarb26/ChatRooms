const path = require("path");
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
const ALLOWED_DOC_MIME = new Set([
  "application/msword",
  "application/x-msword",
  "application/vnd.ms-word",
]);
const ALLOWED_DOCX_MIME = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const ALLOWED_XLS_MIME = new Set([
  "application/vnd.ms-excel",
  "application/msexcel",
  "application/x-msexcel",
  "application/x-ms-excel",
  "application/x-excel",
  "application/x-dos_ms_excel",
  "application/xls",
  "application/x-xls",
]);
const ALLOWED_XLSX_MIME = new Set([
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel.sheet.macroenabled.12",
]);
const ALLOWED_CSV_MIME = new Set([
  "text/csv",
  "application/csv",
  "application/x-csv",
  "text/x-csv",
  "text/comma-separated-values",
  "text/x-comma-separated-values",
  "application/vnd.ms-excel",
  "text/plain",
]);
const ALLOWED_TXT_MIME = new Set([
  "text/plain",
  "application/txt",
  "text/anytext",
]);

const CANONICAL_MIME_BY_EXT = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
};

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

function isOle2Header(buffer) {
  return (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1
  );
}

function isZipHeader(buffer) {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  );
}

function isOoxmlContainer(buffer, marker) {
  return (
    isZipHeader(buffer) &&
    (buffer.includes(marker) || buffer.includes("[Content_Types].xml"))
  );
}

/**
 * Validates actual file magic bytes against declared extension/MIME type.
 * Prevents spoofed extensions (e.g., an executable renamed to .pdf or .png).
 */
function validateFileContent(buffer, mimeType, fileName = "") {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, error: "Uploaded file is empty." };
  }

  const ext = path.extname(String(fileName || "")).slice(1).toLowerCase();
  const mime = String(mimeType || "").toLowerCase();

  // PDF validation: %PDF-
  if (ext === "pdf" || (!ext && ALLOWED_PDF_MIME.has(mime))) {
    const header = buffer.subarray(0, 5).toString("ascii");
    if (header !== "%PDF-") {
      return {
        valid: false,
        error: "Invalid PDF file: file signature does not match PDF format.",
      };
    }
    return {
      valid: true,
      category: "pdf",
      resourceType: "raw",
      resolvedMimeType: CANONICAL_MIME_BY_EXT.pdf,
    };
  }

  // CSV & TXT validation (checked before XLS since Windows often reports .csv as application/vnd.ms-excel)
  if (ext === "csv" || ext === "txt") {
    const allowedMimes = ext === "csv" ? ALLOWED_CSV_MIME : ALLOWED_TXT_MIME;
    if (mime && mime !== "application/octet-stream" && !allowedMimes.has(mime)) {
      return {
        valid: false,
        error: `Invalid MIME type (${mime}) for .${ext} file.`,
      };
    }
    const hasUtf16Bom =
      buffer.length >= 2 &&
      ((buffer[0] === 0xff && buffer[1] === 0xfe) ||
        (buffer[0] === 0xfe && buffer[1] === 0xff));
    const hasNullByte = !hasUtf16Bom && buffer.includes(0x00);
    const startsWithMz = buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a;
    const startsWithElf =
      buffer.length >= 4 &&
      buffer[0] === 0x7f &&
      buffer[1] === 0x45 &&
      buffer[2] === 0x4c &&
      buffer[3] === 0x46;
    if (hasNullByte || startsWithMz || startsWithElf) {
      return {
        valid: false,
        error: `Invalid ${ext.toUpperCase()} file: binary content is not allowed.`,
      };
    }
    return {
      valid: true,
      category: "document",
      resourceType: "raw",
      resolvedMimeType: CANONICAL_MIME_BY_EXT[ext],
    };
  }

  // Word .doc validation: OLE2, RTF, or OOXML Word signature
  if (ext === "doc" || (!ext && ALLOWED_DOC_MIME.has(mime))) {
    const isRtf = buffer.subarray(0, 5).toString("ascii") === "{\\rtf";
    if (!isOle2Header(buffer) && !isRtf && !isOoxmlContainer(buffer, "word/")) {
      return {
        valid: false,
        error: "Invalid DOC file: file signature does not match Word (.doc) format.",
      };
    }
    return {
      valid: true,
      category: "document",
      resourceType: "raw",
      resolvedMimeType: CANONICAL_MIME_BY_EXT.doc,
    };
  }

  // Word .docx validation: ZIP/OOXML signature (PK\x03\x04) + word/ or [Content_Types].xml
  if (ext === "docx" || (!ext && ALLOWED_DOCX_MIME.has(mime))) {
    if (!isOoxmlContainer(buffer, "word/")) {
      return {
        valid: false,
        error: "Invalid DOCX file: file content does not match Word (.docx) format.",
      };
    }
    return {
      valid: true,
      category: "document",
      resourceType: "raw",
      resolvedMimeType: CANONICAL_MIME_BY_EXT.docx,
    };
  }

  // Excel .xls validation: OLE2, OOXML Excel, or XML Spreadsheet 2003
  if (ext === "xls" || (!ext && ALLOWED_XLS_MIME.has(mime))) {
    const headText = buffer.subarray(0, 256).toString("utf8").trimStart();
    const isXmlSheet =
      headText.startsWith("<?xml") || headText.startsWith("<Workbook");
    if (
      !isOle2Header(buffer) &&
      !isOoxmlContainer(buffer, "xl/") &&
      !isXmlSheet
    ) {
      return {
        valid: false,
        error: "Invalid XLS file: file signature does not match Excel (.xls) format.",
      };
    }
    return {
      valid: true,
      category: "document",
      resourceType: "raw",
      resolvedMimeType: CANONICAL_MIME_BY_EXT.xls,
    };
  }

  // Excel .xlsx validation: ZIP/OOXML signature (PK\x03\x04) + xl/ or [Content_Types].xml
  if (ext === "xlsx" || (!ext && ALLOWED_XLSX_MIME.has(mime))) {
    if (!isOoxmlContainer(buffer, "xl/")) {
      return {
        valid: false,
        error: "Invalid XLSX file: file content does not match Excel (.xlsx) format.",
      };
    }
    return {
      valid: true,
      category: "document",
      resourceType: "raw",
      resolvedMimeType: CANONICAL_MIME_BY_EXT.xlsx,
    };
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
    error:
      "Unsupported file type. Only PDF, Word (.doc, .docx), Excel (.xls, .xlsx), CSV, TXT, permitted images (PNG, JPG, GIF, WebP), and audio notes are allowed.",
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
