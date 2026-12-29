
const mongoose = require("mongoose");

// Handle nonexistent routes
const notFound = (req, res) => {
  res.status(404).json({
    message: "Route not found"
  });
};

// Global error handler
const errorHandler = (err, req, res, next) => {

  if (res.headersSent) {
    return next(err);
  }

  // Invalid JSON
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      message: "Invalid JSON request body"
    });
  }

  // Request body too large
  if (err.type === "entity.too.large") {
    return res.status(413).json({
      message: "Request body is too large"
    });
  }

  // Mongoose validation errors
  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({
      message: "Invalid input data"
    });
  }

  // Invalid MongoDB ID or data type
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({
      message: "Invalid ID or data format"
    });
  }

  // Duplicate database entries
  if (err.code === 11000) {
    return res.status(409).json({
      message: "A record with these details already exists"
    });
  }

  // Other client request errors
  const status = err.status || err.statusCode;

  if (
    Number.isInteger(status) &&
    status >= 400 &&
    status < 500
  ) {
    return res.status(status).json({
      message: "Invalid request"
    });
  }

  // Log unexpected errors without exposing details
  console.error("Unhandled server error:", err.name);

  res.status(500).json({
    message: "Internal server error. Please try again later."
  });
};

module.exports = {
  notFound,
  errorHandler
};
