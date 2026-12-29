const mongoose = require("mongoose");

// CUSTOM API ERROR
class ApiError extends Error {
  constructor(status, message) {
    super(message);

    this.name = "ApiError";
    this.status = status;
  }
}

// EXECUTE DATABASE TRANSACTION
async function runTransaction(operation) {
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(
      async () => {
        result = await operation(session);
      },
      {
        readConcern: {
          level: "snapshot",
        },
        writeConcern: {
          w: "majority",
        },
        readPreference: "primary",
      }
    );

    return result;

  } finally {
    await session.endSession();
  }
}

// HANDLE SAFE API ERRORS
function handleTransactionError(error, res, next) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({
      message: error.message,
    });
  }

  return next(error);
}

module.exports = {
  ApiError,
  runTransaction,
  handleTransactionError,
};