const dns = require("node:dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const helmet = require("helmet");

dotenv.config();

const connectDB = require("./config/db");

// Import routes
const authRoutes = require("./routes/authRoutes");
const projectRoutes = require("./routes/projectRoutes");
const taskRoutes = require("./routes/taskRoutes");
const teamRoutes = require("./routes/teamRoutes");
const activityRoutes = require("./routes/activityRoutes");
const userRoutes = require("./routes/userRoutes");

// Import middleware
const protect = require("./middleware/authMiddleware");

const {
  apiLimiter
} = require("./middleware/rateLimitMiddleware");

const {
  notFound,
  errorHandler
} = require("./middleware/errorMiddleware");

// Environment configuration
const isProduction =
  process.env.NODE_ENV === "production";

// Validate environment variables
if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is missing");
}

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is missing");
}

if (
  isProduction &&
  Buffer.byteLength(process.env.JWT_SECRET) < 32
) {
  throw new Error(
    "JWT_SECRET must be at least 32 bytes in production"
  );
}

if (isProduction && !process.env.FRONTEND_URL) {
  throw new Error("FRONTEND_URL is missing");
}

// Allowed frontend origins
const allowedOrigins = new Set();

if (!isProduction) {
  allowedOrigins.add("http://localhost:3000");
  allowedOrigins.add("http://127.0.0.1:3000");
}

if (process.env.FRONTEND_URL) {
  const frontendUrl = new URL(
    process.env.FRONTEND_URL.trim()
  );

  if (
    !["http:", "https:"].includes(frontendUrl.protocol) ||
    frontendUrl.username ||
    frontendUrl.password
  ) {
    throw new Error("Invalid FRONTEND_URL");
  }

  if (
    isProduction &&
    frontendUrl.protocol !== "https:"
  ) {
    throw new Error(
      "FRONTEND_URL must use HTTPS in production"
    );
  }

  allowedOrigins.add(frontendUrl.origin);
}

const app = express();

// Disable Express identification
app.disable("x-powered-by");

// Configure trusted reverse proxy
if (process.env.TRUST_PROXY) {
  const proxyHops = Number(process.env.TRUST_PROXY);

  if (
    !Number.isSafeInteger(proxyHops) ||
    proxyHops < 0
  ) {
    throw new Error("Invalid TRUST_PROXY value");
  }

  app.set("trust proxy", proxyHops);
}

// HTTP security headers
app.use(
  helmet({
    strictTransportSecurity:
      isProduction
        ? undefined
        : false
  })
);

// Secure CORS configuration
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without a browser origin
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.has(origin)) {
        return callback(null, true);
      }

      const error = new Error(
        "Origin not allowed by CORS"
      );

      error.status = 403;

      return callback(error);
    },

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS"
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization"
    ],

    credentials: false,

    maxAge: 600
  })
);

// General API rate limiting
app.use("/api", apiLimiter);

// Prevent caching of API responses
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// Parse JSON with request size limit
app.use(express.json({ limit: "100kb" }));

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/activities", activityRoutes);
app.use("/api/users", userRoutes);

// Protected profile route
app.get("/api/profile", protect, (req, res) => {
  res.json({
    message: "Protected route accessed successfully",
    user: req.user
  });
});

// Backend health check
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to DevFlow API",
    status: "Backend is running"
  });
});

// Handle nonexistent routes
app.use(notFound);

// Global error handling middleware
app.use(errorHandler);

// Server configuration
const PORT = process.env.PORT || 5000;

// Start server
async function startServer() {
  try {
    await connectDB();

    app.listen(PORT, "0.0.0.0", () => {
      console.log("------------------------------");
      console.log("DevFlow API started successfully");
      console.log(`Port: ${PORT}`);
      console.log(
        `Environment: ${isProduction ? "Production" : "Development"}`
      );
      console.log("------------------------------");
    });

  } catch (error) {
    console.error("Unable to start DevFlow server");
    process.exit(1);
  }
}

startServer();