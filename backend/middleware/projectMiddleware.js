const mongoose = require("mongoose");
const Project = require("../models/Project");
const Team = require("../models/Team");

const { getUserId } = require("./teamMiddleware");

// FIND ALL ACCESSIBLE PROJECTS
const getAccessibleProjectFilter = async (
  userId,
  session = null
) => {
  if (!mongoose.isValidObjectId(userId)) {
    throw new Error("Invalid user ID");
  }

  const query = Team.find({
    "members.user": userId,
  }).select("_id");

  if (session) {
    query.session(session);
  }

  const teams = await query;

  const teamIds = teams.map((team) => team._id);

  return {
    $or: [
      {
        owner: userId,
        team: null,
      },
      {
        team: { $in: teamIds },
      },
    ],
  };
};

// CHECK ACCESS TO INDIVIDUAL PROJECT
const getProjectAccess = async (
  projectId,
  userId,
  session = null
) => {
  if (
    !mongoose.isValidObjectId(projectId) ||
    !mongoose.isValidObjectId(userId)
  ) {
    return null;
  }

  const projectQuery = Project.findById(projectId);

  if (session) {
    projectQuery.session(session);
  }

  const project = await projectQuery;

  if (!project) {
    return null;
  }

  const normalizedUserId =
    userId.toString().toLowerCase();

  // PERSONAL PROJECT
  if (!project.team) {
    if (
      project.owner.toString() !== normalizedUserId
    ) {
      return null;
    }

    return {
      project,
      team: null,
      role: "Owner",
      canManage: true,
      isPersonal: true,
    };
  }

  // SHARED PROJECT
  const teamQuery = Team.findOne({
    _id: project.team,
    "members.user": userId,
  });

  if (session) {
    teamQuery.session(session);
  }

  const team = await teamQuery;

  if (!team) {
    return null;
  }

  const membership = team.members.find(
    (member) =>
      member.user.toString() === normalizedUserId
  );

  if (!membership) {
    return null;
  }

  const validRoles = [
    "Owner",
    "Admin",
    "Member",
  ];

  if (!validRoles.includes(membership.role)) {
    return null;
  }

  return {
    project,
    team,
    role: membership.role,
    canManage: ["Owner", "Admin"].includes(
      membership.role
    ),
    isPersonal: false,
  };
};

// MIDDLEWARE: VERIFY PROJECT ACCESS
const requireProjectAccess = async (
  req,
  res,
  next
) => {
  try {
    const userId = getUserId(req);

    const projectId =
      req.params.projectId || req.params.id;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        message: "Invalid user session",
      });
    }

    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({
        message: "Invalid project ID",
      });
    }

    const access = await getProjectAccess(
      projectId,
      userId
    );

    if (!access) {
      return res.status(404).json({
        message: "Project not found or access denied",
      });
    }

    req.project = access.project;
    req.projectTeam = access.team;
    req.projectRole = access.role;
    req.projectAccess = access;

    next();

  } catch (error) {
    console.error(
      "Project access error:",
      error.name
    );

    return res.status(500).json({
      message: "Unable to verify project access",
    });
  }
};

// MIDDLEWARE: RESTRICT PROJECT MANAGEMENT
const requireProjectManager = (
  req,
  res,
  next
) => {
  if (!req.projectAccess?.canManage) {
    return res.status(403).json({
      message:
        "You do not have permission to manage this project",
    });
  }

  next();
};

module.exports = {
  getAccessibleProjectFilter,
  getProjectAccess,
  requireProjectAccess,
  requireProjectManager,
};