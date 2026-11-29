require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");

const User = require("./models/User");
const DailyLog = require("./models/DailyLog");
const authMiddleware = require("./middleware/auth");

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

// MongoDB কানেকশন
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.error("MongoDB Error:", err));

// ১. মোবাইল অ্যাপের প্রথমবারের Setup (ইমেইল + পাসওয়ার্ড bcrypt করে সেভ)
app.post("/api/auth/setup", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password || password.length < 6) {
      return res
        .status(400)
        .json({ message: "সঠিক ইমেইল ও কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      // ইউজার অ্যাপ আনইনস্টল করে আবার ইনস্টল করলে আগের পাসওয়ার্ড মিলিয়ে ঢুকতে পারবে
      const isMatch = await bcrypt.compare(password, existingUser.password);
      if (!isMatch) {
        return res.status(401).json({
          message: "এই ইমেইলে আগেই অ্যাকাউন্ট আছে, কিন্তু পাসওয়ার্ড মেলেনি।",
        });
      }
      return res.status(200).json({ message: "অ্যাকাউন্ট ভেরিফাই হয়েছে।" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({ email: normalizedEmail, password: hashedPassword });

    res.status(201).json({ message: "অ্যাকাউন্ট তৈরি হয়েছে।" });
  } catch (err) {
    res.status(500).json({ message: "সার্ভার এরর।", error: err.message });
  }
});

// ২. ওয়েব ড্যাশবোর্ড লগইন
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = (email || "").trim().toLowerCase();

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ message: "ইমেইল বা পাসওয়ার্ড ভুল।" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "ইমেইল বা পাসওয়ার্ড ভুল।" });
    }

    const token = jwt.sign({ email: user.email }, process.env.JWT_SECRET, {
      expiresIn: "30d",
    });

    res.json({ token, email: user.email });
  } catch (err) {
    res.status(500).json({ message: "লগইন করা যায়নি।", error: err.message });
  }
});

// ৩. মোবাইল অ্যাপ থেকে ডেইলি ডেটা সিঙ্ক
app.post("/api/tracker/sync", async (req, res) => {
  try {
    const {
      email,
      date,
      totalScreenTimeMs = 0,
      screenUnlockCount = 0,
      appUsage = [],
      notifications = [],
    } = req.body;

    if (!email || !date) {
      return res.status(400).json({ message: "Email এবং date প্রয়োজন।" });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const updateQuery = {
      $set: {
        totalScreenTimeMs,
        screenUnlockCount,
        appUsage,
      },
    };

    if (Array.isArray(notifications) && notifications.length > 0) {
      updateQuery.$push = {
        notifications: { $each: notifications },
      };
    }

    await DailyLog.findOneAndUpdate(
      { email: normalizedEmail, date },
      updateQuery,
      { upsert: true, new: true },
    );

    res.status(200).json({ message: "Saved to DB successfully" });
  } catch (err) {
    res
      .status(500)
      .json({ message: "ডেটা সেভ করা যায়নি।", error: err.message });
  }
});

// ৪. ওয়েব ড্যাশবোর্ডের জন্য ডেটা ফেচ (গত ৭ বা ৩০ দিনের ডেটা)
app.get("/api/tracker/stats", authMiddleware, async (req, res) => {
  try {
    const days = parseInt(req.query.days, 10) || 7;
    const logs = await DailyLog.find({ email: req.user.email })
      .sort({ date: -1 })
      .limit(days)
      .lean();

    res.json({ email: req.user.email, logs });
  } catch (err) {
    res
      .status(500)
      .json({ message: "স্ট্যাটস লোড করা যায়নি।", error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
if (process.env.NODE_ENV !== "production") {
  app.listen(PORT, () =>
    console.log(`Every Step Server running on port ${PORT}`),
  );
}

module.exports = app;
