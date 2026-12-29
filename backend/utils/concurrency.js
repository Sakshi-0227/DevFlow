const mongoose = require("mongoose");

const Team = require("../models/Team");
const Project = require("../models/Project");

const { ApiError } = require("./transaction");

// REQUIRE ACTIVE TRANSACTION
function requireTransaction(session) {
  if (!session || !session.inTransaction()) {
    throw new Error(
      "An active database transaction is required"
    );
  }
}

// LOCK TEAM AND VERIFY CURRENT MEMBERSHIP
async function lockTeam(
  teamId,
  userId,
  session,
  allowedRoles = ["Owner", "Admin", "Member"]
) {
  requireTransaction(session);

  if (
    !mongoose.isValidObjectId(teamId) ||
    !mongoose.isValidObjectId(userId)
  ) {
    throw new ApiError(400, "Invalid team or user ID");
  }

  const team = await Team.findOneAndUpdate(
    {
      _id: teamId,
      members: {
        $elemMatch: {
          user: userId,
          role: { $in: allowedRoles },
        },
      },
    },
    {
      $inc: {
        revision: 1,
      },
    },
    {
      new: true,
      session,
      timestamps: false,
    }
  );

  if (!team) {
    throw new ApiError(
      403,
      "Team access denied or permission changed"
    );
  }

  return team;
}

// LOCK PROJECT AND VERIFY CURRENT ACCESS
async function lockProject(
  projectId,
  userId,
  session,
  managerOnly = false
) {
  requireTransaction(session);

  if (
    !mongoose.isValidObjectId(projectId) ||
    !mongoose.isValidObjectId(userId)
  ) {
    throw new ApiError(
      400,
      "Invalid project or user ID"
    );
  }

  const existingProject = await Project.findById(
    projectId
  ).session(session);

  if (!existingProject) {
    throw new ApiError(404, "Project not found");
  }

  let team = null;
  let role = "Owner";

  const normalizedUserId =
    userId.toString().toLowerCase();

  // SHARED PROJECT
  if (existingProject.team) {
    const allowedRoles = managerOnly
      ? ["Owner", "Admin"]
      : ["Owner", "Admin", "Member"];

    team = await lockTeam(
      existingProject.team,
      userId,
      session,
      allowedRoles
    );

    const membership = team.members.find(
      (member) =>
        member.user.toString() === normalizedUserId
    );

    if (!membership) {
      throw new ApiError(
        403,
        "Project access denied"
      );
    }

    role = membership.role;

  } else {
    // PERSONAL PROJECT
    if (
      existingProject.owner.toString() !==
      normalizedUserId
    ) {
      throw new ApiError(
        404,
        "Project not found or access denied"
      );
    }
  }

  // LOCK PROJECT DOCUMENT
  const project = await Project.findOneAndUpdate(
    {
      _id: projectId,
      team: existingProject.team || null,
      owner: existingProject.owner,
    },
    {
      $inc: {
        revision: 1,
      },
    },
    {
      new: true,
      session,
      timestamps: false,
    }
  );

  if (!project) {
    throw new ApiError(
      404,
      "Project no longer exists"
    );
  }

  return {
    project,
    team,
    role,
    canManage: ["Owner", "Admin"].includes(role),
    isPersonal: !team,
  };
}

module.exports = {
  requireTransaction,
  lockTeam,
  lockProject,
};