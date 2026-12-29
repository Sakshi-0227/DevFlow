
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const protect = require("../middleware/authMiddleware");

const {
  getUserId
} = require("../middleware/teamMiddleware");

const {
  passwordLimiter
} = require("../middleware/rateLimitMiddleware");

const router = express.Router();

// Protect all user routes
router.use(protect);

// Validate user session
router.use((req, res, next) => {
  const userId = getUserId(req);

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({
      message: "Invalid user session"
    });
  }

  next();
});

// GET USER PROFILE
router.get("/profile", async (req, res) => {
  try {
    const userId = getUserId(req);

    const user = await User.findById(userId)
      .select("name email createdAt updatedAt");

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    res.status(200).json({
      user
    });

  } catch (error) {
    console.error("Profile fetch error:", error.message);

    res.status(500).json({
      message: "Unable to fetch profile"
    });
  }
});

// UPDATE USER PROFILE
router.put("/profile", async (req, res) => {
  try {
    const userId = getUserId(req);
    const { name } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 100
    ) {
      return res.status(400).json({
        message: "Name must contain 1 to 100 characters"
      });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      {
        $set: {
          name: name.trim()
        }
      },
      {
        new: true,
        runValidators: true
      }
    ).select("name email createdAt updatedAt");

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    res.status(200).json({
      message: "Profile updated successfully",
      user
    });

  } catch (error) {
    console.error("Profile update error:", error.message);

    res.status(500).json({
      message: "Unable to update profile"
    });
  }
});

// CHANGE PASSWORD WITH RATE LIMITING
router.put("/password", passwordLimiter, async (req, res) => {
  try {
    const userId = getUserId(req);

    const {
      currentPassword,
      newPassword,
      confirmPassword
    } = req.body;

    // Validate required fields
    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      typeof confirmPassword !== "string" ||
      !currentPassword ||
      !newPassword ||
      !confirmPassword
    ) {
      return res.status(400).json({
        message: "All password fields are required"
      });
    }

    if (Buffer.byteLength(currentPassword) > 72) {
      return res.status(400).json({
        message: "Invalid current password"
      });
    }

    // Validate new password length
    if (
      newPassword.length < 8 ||
      Buffer.byteLength(newPassword) > 72
    ) {
      return res.status(400).json({
        message: "Password must be at least 8 characters and at most 72 bytes"
      });
    }

    // Verify password confirmation
    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        message: "New passwords do not match"
      });
    }

    // Retrieve user with password hash
    const user = await User.findById(userId)
      .select("+password");

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    // Verify current password
    const isPasswordCorrect = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!isPasswordCorrect) {
      return res.status(400).json({
        message: "Current password is incorrect"
      });
    }

    // Prevent reuse of current password
    const isSamePassword = await bcrypt.compare(
      newPassword,
      user.password
    );

    if (isSamePassword) {
      return res.status(400).json({
        message: "New password must be different from your current password"
      });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(
      newPassword,
      12
    );

    // Update password and invalidate existing sessions
    const result = await User.updateOne(
      {
        _id: userId,
        password: user.password
      },
      {
        $set: {
          password: hashedPassword
        },
        $inc: {
          tokenVersion: 1
        }
      }
    );

    // Prevent conflicting password updates
    if (result.matchedCount === 0) {
      return res.status(409).json({
        message: "Password has changed. Please try again."
      });
    }

    res.status(200).json({
      message: "Password changed successfully"
    });

  } catch (error) {
    console.error("Password change error:", error.message);

    res.status(500).json({
      message: "Unable to change password"
    });
  }
});

module.exports = router;
