const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema({
  roomId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  message: { type: String, required: true },
  kind: { type: String, enum: ["text", "file"], default: "text" },
  documentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Document",
    required: false,
  },
  isQuestion: { type: Boolean, default: false },
  isPinned: { type: Boolean, default: false },
  pinnedBy: { type: String, default: null },
  pinnedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

messageSchema.index({ roomId: 1, createdAt: 1 });
messageSchema.index({ roomId: 1, isPinned: 1, createdAt: -1 });

module.exports = mongoose.model("Message", messageSchema);
