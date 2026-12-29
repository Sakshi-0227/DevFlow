
const Activity = require("../models/Activity");

const logActivity = async ({
  user,
  action,
  description,
  project = null,
  task = null,
  team = null,
  metadata = {},
  session = null,
}) => {
  try {
    const activity = new Activity({
      user,
      action,
      description,
      project,
      task,
      team,
      metadata,
    });

    await activity.save(
      session ? { session } : {}
    );

    return activity;

  } catch (error) {
    console.error(
      "Activity logging failed:",
      error.message
    );

    if (session) {
      throw error;
    }

    return null;
  }
};

module.exports = logActivity;
