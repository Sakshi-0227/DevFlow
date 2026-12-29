
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const {
  loginLimiter,
  registerLimiter
} = require("../middleware/rateLimitMiddleware");

const router = express.Router();

// Email validation
const isValidEmail = (email) => {
  return (
    typeof email === "string" &&
    email.trim().length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  );
};

// Generate JWT token
const generateToken = (userId, tokenVersion = 0) => {
  return jwt.sign(
    {
      id: userId,
      tokenVersion: tokenVersion
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "7d",
      algorithm: "HS256"
    }
  );
};

// REGISTER USER
router.post("/register", registerLimiter, async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    // Validate name
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 100
    ) {
      return res.status(400).json({
        message: "Name must contain 1 to 100 characters"
      });
    }

    // Validate email
    if (!isValidEmail(email)) {
      return res.status(400).json({
        message: "Enter a valid email address"
      });
    }

    // Validate password
    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    ) {
      return res.status(400).json({
        message: "Password must be at least 8 characters and at most 72 bytes"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check existing account
    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Email already registered"
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create user
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      tokenVersion: 0
    });

    res.status(201).json({
      message: "Registration successful",
      token: generateToken(
        user._id,
        user.tokenVersion ?? 0
      ),
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Email already registered"
      });
    }

    console.error("Registration error:", error.name);

    res.status(500).json({
      message: "Registration failed"
    });
  }
});

// LOGIN USER
router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};

    // Validate login input
    if (
      !isValidEmail(email) ||
      typeof password !== "string" ||
      !password ||
      Buffer.byteLength(password) > 72
    ) {
      return res.status(400).json({
        message: "Enter a valid email and password"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Find user
    const user = await User.findOne({
      email: normalizedEmail
    }).select("+password +tokenVersion");

    // Verify credentials
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    res.status(200).json({
      message: "Login successful",
      token: generateToken(
        user._id,
        user.tokenVersion ?? 0
      ),
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });

  } catch (error) {
    console.error("Login error:", error.name);

    res.status(500).json({
      message: "Login failed"
    });
  }
});

module.exports = router;
