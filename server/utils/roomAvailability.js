const AVAILABILITY_DAYS = {
  "1d": 1,
  "10d": 10,
  "30d": 30,
  permanent: null,
};

const AVAILABILITY_LABELS = {
  "1d": "1 Day",
  "10d": "10 Days",
  "30d": "30 Days",
  permanent: "Permanent",
};

function normalizeAvailability(value) {
  const key = String(value || "1d").trim().toLowerCase();
  if (key in AVAILABILITY_DAYS) return key;
  return null;
}

/**
 * Computes UTC expiration Date from server time.
 * Permanent rooms return null.
 */
function computeExpiresAt(availability, now = new Date()) {
  const key = normalizeAvailability(availability) || "1d";
  const days = AVAILABILITY_DAYS[key];
  if (days == null) return null;
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * Checks whether a room has expired.
 * Legacy rooms without availability or expiresAt are treated as non-expired.
 */
function isRoomExpired(room, now = new Date()) {
  if (!room) return true;
  if (room.availability === "permanent") return false;
  if (!room.expiresAt) return false;
  return new Date(room.expiresAt).getTime() <= now.getTime();
}

module.exports = {
  AVAILABILITY_DAYS,
  AVAILABILITY_LABELS,
  normalizeAvailability,
  computeExpiresAt,
  isRoomExpired,
};
