const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeAvailability,
  computeExpiresAt,
  isRoomExpired,
} = require("../utils/roomAvailability");
const {
  isCloudinaryConfigured,
  validateFileContent,
  uploadBufferToCloudinary,
  deleteFromCloudinary,
} = require("../services/cloudinaryService");
const {
  generateShortCode,
  normalizeDuration,
  LINK_DURATIONS_MS,
} = require("../services/shareLinkService");

test("Room availability: normalizeAvailability & computeExpiresAt for 1d, 10d, 30d, permanent", () => {
  const base = new Date("2026-01-01T00:00:00.000Z");

  assert.equal(normalizeAvailability("1d"), "1d");
  assert.equal(normalizeAvailability("10d"), "10d");
  assert.equal(normalizeAvailability("30d"), "30d");
  assert.equal(normalizeAvailability("permanent"), "permanent");
  assert.equal(normalizeAvailability("99d"), null);

  const exp1 = computeExpiresAt("1d", base);
  assert.equal(exp1.toISOString(), "2026-01-02T00:00:00.000Z");

  const exp10 = computeExpiresAt("10d", base);
  assert.equal(exp10.toISOString(), "2026-01-11T00:00:00.000Z");

  const exp30 = computeExpiresAt("30d", base);
  assert.equal(exp30.toISOString(), "2026-01-31T00:00:00.000Z");

  const expPerm = computeExpiresAt("permanent", base);
  assert.equal(expPerm, null);
});

test("Room availability: isRoomExpired handles active, expired, permanent, and legacy rooms", () => {
  const now = new Date("2026-01-10T00:00:00.000Z");

  assert.equal(isRoomExpired(null, now), true);
  assert.equal(
    isRoomExpired({ availability: "permanent", expiresAt: null }, now),
    false
  );
  assert.equal(
    isRoomExpired(
      { availability: "10d", expiresAt: new Date("2026-01-11T00:00:00.000Z") },
      now
    ),
    false
  );
  assert.equal(
    isRoomExpired(
      { availability: "1d", expiresAt: new Date("2026-01-05T00:00:00.000Z") },
      now
    ),
    true
  );
  // Legacy room without availability or expiresAt should remain accessible
  assert.equal(isRoomExpired({ password: "legacy-room" }, now), false);
});

test("Cloudinary validation: accepts valid PDF, DOC, DOCX, CSV, TXT, and image signatures", () => {
  const pdfBuf = Buffer.from("%PDF-1.7\n%sample", "ascii");
  const pdfRes = validateFileContent(pdfBuf, "application/pdf", "sample.pdf");
  assert.equal(pdfRes.valid, true);
  assert.equal(pdfRes.resolvedMimeType, "application/pdf");

  const docBuf = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]);
  const docRes = validateFileContent(docBuf, "application/msword", "sample.doc");
  assert.equal(docRes.valid, true);
  assert.equal(docRes.resolvedMimeType, "application/msword");

  const rtfDocRes = validateFileContent(
    Buffer.from("{\\rtf1\\ansi Hello}", "ascii"),
    "application/msword",
    "notes.doc"
  );
  assert.equal(rtfDocRes.valid, true);
  assert.equal(rtfDocRes.resolvedMimeType, "application/msword");

  const docxBuf = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("word/document.xml[Content_Types].xml", "ascii"),
  ]);
  const docxRes = validateFileContent(
    docxBuf,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "sample.docx"
  );
  assert.equal(docxRes.valid, true);
  assert.equal(
    docxRes.resolvedMimeType,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );

  const xlsRes = validateFileContent(docBuf, "application/vnd.ms-excel", "sheet.xls");
  assert.equal(xlsRes.valid, true);
  assert.equal(xlsRes.resolvedMimeType, "application/vnd.ms-excel");

  const xlsxBuf = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("xl/workbook.xml[Content_Types].xml", "ascii"),
  ]);
  const xlsxRes = validateFileContent(
    xlsxBuf,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "sheet.xlsx"
  );
  assert.equal(xlsxRes.valid, true);
  assert.equal(
    xlsxRes.resolvedMimeType,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );

  const csvRes = validateFileContent(
    Buffer.from("name,score\nAlice,95\n", "utf8"),
    "text/csv",
    "sample.csv"
  );
  assert.equal(csvRes.valid, true);
  assert.equal(csvRes.resolvedMimeType, "text/csv");

  const csvExcelMimeRes = validateFileContent(
    Buffer.from("name,score\nBob,88\n", "utf8"),
    "application/vnd.ms-excel",
    "windows-export.csv"
  );
  assert.equal(csvExcelMimeRes.valid, true);
  assert.equal(csvExcelMimeRes.resolvedMimeType, "text/csv");

  const txtRes = validateFileContent(
    Buffer.from("Lab notes line 1\nLab notes line 2\n", "utf8"),
    "text/plain",
    "sample.txt"
  );
  assert.equal(txtRes.valid, true);
  assert.equal(txtRes.resolvedMimeType, "text/plain");

  const utf16TxtBuf = Buffer.concat([
    Buffer.from([0xff, 0xfe]),
    Buffer.from("Hi", "utf16le"),
  ]);
  const utf16TxtRes = validateFileContent(utf16TxtBuf, "text/plain", "unicode.txt");
  assert.equal(utf16TxtRes.valid, true);
  assert.equal(utf16TxtRes.resolvedMimeType, "text/plain");

  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.equal(validateFileContent(pngBuf, "image/png", "shot.png").valid, true);

  const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
  assert.equal(validateFileContent(jpgBuf, "image/jpeg", "photo.jpg").valid, true);

  const gifBuf = Buffer.from("GIF89a...", "ascii");
  assert.equal(validateFileContent(gifBuf, "image/gif", "anim.gif").valid, true);

  const webpBuf = Buffer.from("RIFF\x00\x00\x00\x00WEBP", "ascii");
  assert.equal(validateFileContent(webpBuf, "image/webp", "pic.webp").valid, true);

  // Extensionless filenames with valid Word MIME and magic bytes
  assert.equal(validateFileContent(docBuf, "application/msword", "resume").valid, true);
  assert.equal(
    validateFileContent(
      docxBuf,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "resume"
    ).valid,
    true
  );
  // Browser reporting generic MIME for .doc/.docx still succeeds when signature matches
  assert.equal(validateFileContent(docBuf, "application/octet-stream", "report.doc").valid, true);
  assert.equal(validateFileContent(docxBuf, "application/octet-stream", "report.docx").valid, true);
});

test("Cloudinary validation: rejects spoofed or unsupported files (.exe, .zip, fake .doc/.docx/.txt)", () => {
  const fakePdf = Buffer.from("MZ\x90\x00not a pdf", "ascii");
  assert.equal(validateFileContent(fakePdf, "application/pdf", "evil.pdf").valid, false);

  const fakeDoc = Buffer.from("plain text pretending to be doc", "ascii");
  assert.equal(validateFileContent(fakeDoc, "application/msword", "fake.doc").valid, false);

  const plainZipAsDocx = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("random.bin", "ascii"),
  ]);
  assert.equal(
    validateFileContent(
      plainZipAsDocx,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "fake.docx"
    ).valid,
    false
  );

  assert.equal(
    validateFileContent(
      plainZipAsDocx,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "fake.xlsx"
    ).valid,
    false
  );

  assert.equal(
    validateFileContent(fakeDoc, "application/vnd.ms-excel", "fake.xls").valid,
    false
  );

  const binaryAsTxt = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]);
  assert.equal(validateFileContent(binaryAsTxt, "text/plain", "evil.txt").valid, false);

  const fakePng = Buffer.from("<html>not an image</html>", "ascii");
  assert.equal(validateFileContent(fakePng, "image/png", "fake.png").valid, false);

  assert.equal(
    validateFileContent(Buffer.from("hello"), "application/x-msdownload", "app.exe").valid,
    false
  );
  assert.equal(
    validateFileContent(Buffer.from([0x50, 0x4b, 0x03, 0x04]), "application/zip", "archive.zip").valid,
    false
  );
  assert.equal(validateFileContent(Buffer.alloc(0), "application/pdf", "empty.pdf").valid, false);
});

test("Cloudinary error handling when credentials are not configured", async () => {
  const prev = {
    name: process.env.CLOUDINARY_CLOUD_NAME,
    key: process.env.CLOUDINARY_API_KEY,
    secret: process.env.CLOUDINARY_API_SECRET,
  };
  delete process.env.CLOUDINARY_CLOUD_NAME;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;

  try {
    assert.equal(isCloudinaryConfigured(), false);
    await assert.rejects(
      () =>
        uploadBufferToCloudinary(Buffer.from("%PDF-1.4"), {
          roomId: "test",
          fileName: "a.pdf",
          resourceType: "raw",
        }),
      (err) => err.code === "CLOUDINARY_NOT_CONFIGURED"
    );

    const delRes = await deleteFromCloudinary("some/public_id", "raw");
    assert.equal(delRes.ok, false);
  } finally {
    if (prev.name) process.env.CLOUDINARY_CLOUD_NAME = prev.name;
    if (prev.key) process.env.CLOUDINARY_API_KEY = prev.key;
    if (prev.secret) process.env.CLOUDINARY_API_SECRET = prev.secret;
  }
});

test("Share links: short alphanumeric codes and duration validation", () => {
  const codes = new Set();
  for (let i = 0; i < 50; i++) {
    const code = generateShortCode();
    assert.match(code, /^[A-Za-z0-9]{8}$/);
    codes.add(code);
  }
  assert.equal(codes.size, 50);

  assert.equal(normalizeDuration("1h"), "1h");
  assert.equal(normalizeDuration("24h"), "24h");
  assert.equal(normalizeDuration("7d"), "7d");
  assert.equal(normalizeDuration("365d"), null);
  assert.equal(LINK_DURATIONS_MS["1h"], 3600000);
  assert.equal(LINK_DURATIONS_MS["24h"], 86400000);
  assert.equal(LINK_DURATIONS_MS["7d"], 604800000);
});
