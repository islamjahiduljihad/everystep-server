const mongoose = require("mongoose");

const appUsageSchema = new mongoose.Schema(
  {
    packageName: String,
    appName: String,
    durationMs: Number,
    openCount: Number,
  },
  { _id: false },
);

const notificationSchema = new mongoose.Schema(
  {
    packageName: String,
    appName: String,
    title: String,
    text: String,
    timestamp: Number,
  },
  { _id: false },
);

const dailyLogSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    date: {
      type: String,
      required: true,
    },
    totalScreenTimeMs: {
      type: Number,
      default: 0,
    },
    screenUnlockCount: {
      type: Number,
      default: 0,
    },
    appUsage: [appUsageSchema],
    notifications: [notificationSchema],
  },
  { timestamps: true },
);

dailyLogSchema.index({ email: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("DailyLog", dailyLogSchema);
