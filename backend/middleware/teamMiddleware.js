const mongoose = require("mongoose");
const Team = require("../models/Team");

// Get logged-in user's ID
function getUserId(req) {
  return req.user?._id || req.user?.id || req.user?.userId;
}

// Verify team membership
const requireTeamMember = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const teamId = req.params.teamId;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        message: "Invalid user session",
      });
    }

    if (!mongoose.isValidObjectId(teamId)) {
      return res.status(400).json({
        message: "Invalid team ID",
      });
    }

    const team = await Team.findOne({
      _id: teamId,
      "members.user": userId,
    });

    if (!team) {
      return res.status(404).json({
        message: "Team not found or access denied",
      });
    }

    const membership = team.members.find(
      (member) =>
        member.user.toString() === userId.toString()
    );

    if (!membership) {
      return res.status(403).json({
        message: "You are not a member of this team",
      });
    }

    // Attach team information to the request
    req.team = team;
    req.teamRole = membership.role;
    req.teamMember = membership;

    next();
  } catch (error) {
    console.error("Team authorization error:", error.message);

    return res.status(500).json({
      message: "Unable to verify team access",
    });
  }
};

// Verify allowed team roles
const requireTeamRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.team || !req.teamRole) {
      return res.status(403).json({
        message: "Team membership verification required",
      });
    }

    if (!allowedRoles.includes(req.teamRole)) {
      return res.status(403).json({
        message: "You do not have permission to perform this action",
      });
    }

    next();
  };
};

module.exports = {
  getUserId,
  requireTeamMember,
  requireTeamRole,
};