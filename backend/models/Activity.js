const mongoose = require("mongoose");

const activitySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    action: {
      type: String,
      enum: [
        "PROJECT_CREATED",
        "PROJECT_UPDATED",
        "PROJECT_DELETED",
        "TASK_CREATED",
        "TASK_UPDATED",
        "TASK_DELETED",
        "TASK_ASSIGNED",
        "TASK_STATUS_CHANGED",
        "TASK_COMPLETED",
        "TEAM_CREATED",
        "TEAM_UPDATED",
        "TEAM_DELETED",
        "MEMBER_ADDED",
        "MEMBER_REMOVED",
        "MEMBER_ROLE_CHANGED",
      ],
      required: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },

    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      default: null,
    },

    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      default: null,
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
  }
);

// USER ACTIVITY INDEX
activitySchema.index({
  user: 1,
  team: 1,
  createdAt: -1,
  _id: -1,
});

// PROJECT ACTIVITY INDEX
activitySchema.index({
  project: 1,
  createdAt: -1,
  _id: -1,
});

// TEAM ACTIVITY INDEX
activitySchema.index({
  team: 1,
  createdAt: -1,
  _id: -1,
});

// USER ACTION FILTER INDEX
activitySchema.index({
  user: 1,
  team: 1,
  action: 1,
  createdAt: -1,
  _id: -1,
});

// TEAM ACTION FILTER INDEX
activitySchema.index({
  team: 1,
  action: 1,
  createdAt: -1,
  _id: -1,
});

// PROJECT ACTION FILTER INDEX
activitySchema.index({
  project: 1,
  action: 1,
  createdAt: -1,
  _id: -1,
});

module.exports = mongoose.model(
  "Activity",
  activitySchema
);