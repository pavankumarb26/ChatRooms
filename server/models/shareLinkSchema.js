const mongoose = require("mongoose");

const shareLinkSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  roomId: {
    type: String,
    required: true,
    index: true,
  },
  duration: {
    type: String,
    enum: ["1h", "24h", "7d"],
    required: true,
  },
  createdBy: {
    type: String,
    default: "Anonymous",
    trim: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  expiresAt: {
    type: Date,
    required: true,
    index: true,
  },
  revokedAt: {
    type: Date,
    default: null,
  },
  accessCount: {
    type: Number,
    default: 0,
  },
});

shareLinkSchema.index({ roomId: 1, createdAt: -1 });

module.exports = mongoose.model("ShareLink", shareLinkSchema);
