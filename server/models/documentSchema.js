const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
    roomId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, "please provide a document title"],
      trim: true,
    },
    fileName: {
      type: String,
      required: true,
    },
    filePath: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    fileData: {
      type: Buffer,
      required: false,
    },
    storageProvider: {
      type: String,
      enum: ["cloudinary", "mongo"],
      default: "mongo",
    },
    publicId: {
      type: String,
      default: null,
      index: true,
    },
    secureUrl: {
      type: String,
      default: null,
    },
    resourceType: {
      type: String,
      default: "raw",
    },
    cloudinaryFormat: {
      type: String,
      default: null,
    },
    uploadedBy: {
      type: String,
      default: "",
    },
    pendingDeletion: {
      type: Boolean,
      default: false,
      index: true,
    },
    extractedText: {
      type: String,
      default: "",
    },
    chunks: [
      {
        content: {
          type: String,
          required: true,
        },
        pageNumber: {
          type: Number,
          default: 0,
        },
        chunkIndex: {
          type: Number,
          required: true,
        },
      },
    ],
    uploadDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ["processing", "ready", "failed"],
      default: "processing",
    },
  },
  { timestamps: true }
);

documentSchema.index({ userId: 1, uploadDate: -1 });
documentSchema.index({ roomId: 1, uploadDate: -1 });

module.exports = mongoose.model("Document", documentSchema);
