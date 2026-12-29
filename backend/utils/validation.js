
const mongoose = require("mongoose");

// Validate required text
const isValidText = (value, maxLength) => {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= maxLength
  );
};

// Validate optional text
const isValidOptionalText = (value, maxLength) => {
  return (
    typeof value === "string" &&
    value.trim().length <= maxLength
  );
};

// Validate MongoDB ID
const isValidId = (value) => {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value) &&
    mongoose.isValidObjectId(value)
  );
};

// Validate priority
const isValidPriority = (value) => {
  return ["Low", "Medium", "High"].includes(value);
};

// Validate project status
const isValidProjectStatus = (value) => {
  return [
    "Planning",
    "In Progress",
    "Completed"
  ].includes(value);
};

// Validate task status
const isValidTaskStatus = (value) => {
  return [
    "To Do",
    "In Progress",
    "Done"
  ].includes(value);
};

// Validate deadline
const isValidDeadline = (value) => {
  if (value === null || value === "") {
    return true;
  }

  if (typeof value !== "string") {
    return false;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

// Validate email format
const isValidEmail = (value) => {
  return (
    typeof value === "string" &&
    value.trim().length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  );
};

module.exports = {
  isValidText,
  isValidOptionalText,
  isValidId,
  isValidPriority,
  isValidProjectStatus,
  isValidTaskStatus,
  isValidDeadline,
  isValidEmail
};
