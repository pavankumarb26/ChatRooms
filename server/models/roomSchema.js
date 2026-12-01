const mongoose = require("mongoose");

const roomSchema = new mongoose.Schema({
  password: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
  },
  availability: {
    type: String,
    enum: ["1d", "10d", "30d", "permanent"],
    default: "1d",
  },
  expiresAt: {
    type: Date,
    default: null,
  },
  ownerName: {
    type: String,
    default: "",
    trim: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

roomSchema.index({ expiresAt: 1 });

module.exports = mongoose.model("Room", roomSchema);
