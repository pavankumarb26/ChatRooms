const mongoose = require("mongoose");
const Message = require("../models/messageSchema");
const Room = require("../models/roomSchema");
const Document = require("../models/documentSchema");
const ShareLink = require("../models/shareLinkSchema");

const connectDB = async () => {
  try {
    const db = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${db.connection.host}`);

    const rooms = mongoose.connection.collection("rooms");

    // Remove legacy index from old schema (roomId), if the collection & index exist.
    try {
      await rooms.dropIndex("roomId_1");
      console.log("Dropped legacy index: roomId_1");
    } catch (indexErr) {
      if (
        indexErr.codeName !== "IndexNotFound" &&
        indexErr.codeName !== "NamespaceNotFound" &&
        indexErr.code !== 26 &&
        indexErr.code !== 27
      ) {
        throw indexErr;
      }
    }

    // Ensure password is the unique room identifier.
    await rooms.createIndex({ password: 1 }, { unique: true });

    // ✅ Sync indexes from updated schemas
    await Message.syncIndexes();
    await Room.syncIndexes();
    await Document.syncIndexes();
    await ShareLink.syncIndexes();
    console.log("Indexes synced ✅");

  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;