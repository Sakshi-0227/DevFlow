
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Access denied. Please log in."
    });
  }

  const token = authHeader.split(" ")[1];

  let decoded;

  // Verify JWT signature, algorithm and expiration
  try {
    decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        algorithms: ["HS256"]
      }
    );
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token."
    });
  }

  // Validate token payload
  if (
    !decoded ||
    typeof decoded !== "object" ||
    typeof decoded.id !== "string" ||
    !mongoose.isValidObjectId(decoded.id) ||
    !Number.isSafeInteger(decoded.tokenVersion) ||
    decoded.tokenVersion < 0
  ) {
    return res.status(401).json({
      message: "Invalid session. Please log in again."
    });
  }

  try {
    // Verify that the user still exists
    const user = await User.findById(decoded.id)
      .select("_id +tokenVersion")
      .lean();

    if (!user) {
      return res.status(401).json({
        message: "User account no longer exists."
      });
    }

    // Verify session version
    const currentVersion = user.tokenVersion ?? 0;

    if (decoded.tokenVersion !== currentVersion) {
      return res.status(401).json({
        message: "Session expired. Please log in again."
      });
    }

    // Preserve compatibility with existing routes
    req.user = decoded;

    next();

  } catch (error) {
    console.error(
      "Authentication verification error:",
      error.message
    );

    return res.status(500).json({
      message: "Unable to verify authentication."
    });
  }
};

module.exports = protect;
