const express = require("express");
const mongoose = require("mongoose");

const Team = require("../models/Team");
const User = require("../models/User");
const Project = require("../models/Project");
const Task = require("../models/Task");

const protect = require("../middleware/authMiddleware");
const logActivity = require("../utils/activityLogger");

const {
  getUserId,
  requireTeamMember,
} = require("../middleware/teamMiddleware");

const {
  isValidText,
  isValidOptionalText,
  isValidId,
  isValidEmail,
} = require("../utils/validation");

const {
  ApiError,
  runTransaction,
  handleTransactionError,
} = require("../utils/transaction");

const {
  lockTeam,
} = require("../utils/concurrency");

const router = express.Router();

router.use(protect);

// VALIDATE USER SESSION
router.use((req, res, next) => {
  if (!mongoose.isValidObjectId(getUserId(req))) {
    return res.status(401).json({
      message: "Invalid user session",
    });
  }

  next();
});

// VALIDATE ROUTE PARAMETERS
router.param("teamId", (req, res, next, value) => {
  if (!isValidId(value)) {
    return res.status(400).json({
      message: "Invalid team ID",
    });
  }

  req.params.teamId = value.toLowerCase();
  next();
});

router.param("userId", (req, res, next, value) => {
  if (!isValidId(value)) {
    return res.status(400).json({
      message: "Invalid user ID",
    });
  }

  req.params.userId = value.toLowerCase();
  next();
});

// VALIDATE REQUEST BODY
function isValidBody(body) {
  return (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body)
  );
}

// VALIDATE ALLOWED FIELDS
function validateFields(body, allowedFields) {
  if (!isValidBody(body)) {
    return "Invalid request body";
  }

  if (
    Object.keys(body).some(
      (key) => !allowedFields.includes(key)
    )
  ) {
    return "Request contains unsupported fields";
  }

  if (Object.keys(body).length === 0) {
    return "No fields provided";
  }

  return null;
}

// VALIDATE TEAM DETAILS
function validateTeamInput(body, isUpdate = false) {
  const fieldError = validateFields(body, [
    "name",
    "description",
  ]);

  if (fieldError) {
    return fieldError;
  }

  if (!isUpdate || Object.hasOwn(body, "name")) {
    if (!isValidText(body.name, 100)) {
      return "Team name must contain 1 to 100 characters";
    }
  }

  if (Object.hasOwn(body, "description")) {
    if (!isValidOptionalText(body.description, 500)) {
      return "Team description must not exceed 500 characters";
    }
  }

  return null;
}

// FORMAT SAFE TEAM RESPONSE
function formatTeam(team) {
  const data = team.toObject();

  delete data.revision;

  return data;
}

// RETURN POPULATED TEAM DETAILS
async function getTeamDetails(
  teamId,
  session = null
) {
  const query = Team.findById(teamId);

  if (session) {
    query.session(session);
  }

  const team = await query;

  if (!team) {
    throw new ApiError(
      404,
      "Team not found"
    );
  }

  // Populate sequentially inside transactions
  await team.populate({
    path: "owner",
    select: "name email",
    options: { session },
  });

  await team.populate({
    path: "members.user",
    select: "name email",
    options: { session },
  });

  return formatTeam(team);
}

// RECORD TEAM ACTIVITY
async function recordTeamActivity({
  req,
  team,
  action,
  description,
  metadata = {},
  session = null,
}) {
  return logActivity({
    user: getUserId(req),
    action,
    description,
    team: team._id,
    metadata: {
      teamName: team.name,
      ...metadata,
    },
    session,
  });
}

// CREATE TEAM
router.post("/", async (req, res, next) => {
  try {
    const validationError = validateTeamInput(
      req.body
    );

    if (validationError) {
      return res.status(400).json({
        message: validationError,
      });
    }

    const { name, description } = req.body;
    const userId = getUserId(req);

    const result = await runTransaction(
      async (session) => {
        const [team] = await Team.create(
          [
            {
              name: name.trim(),
              description:
                description?.trim() || "",
              owner: userId,
              members: [
                {
                  user: userId,
                  role: "Owner",
                },
              ],
            },
          ],
          { session }
        );

        await recordTeamActivity({
          req,
          team,
          action: "TEAM_CREATED",
          description:
            `Created team "${team.name}"`,
          session,
        });

        return getTeamDetails(
          team._id,
          session
        );
      }
    );

    res.status(201).json(result);

  } catch (error) {
    return handleTransactionError(
      error,
      res,
      next
    );
  }
});

// GET ALL MY TEAMS
router.get("/", async (req, res) => {
  try {
    const teams = await Team.find({
      "members.user": getUserId(req),
    })
      .populate("owner", "name email")
      .populate("members.user", "name email")
      .sort({ createdAt: -1 });

    res.json(
      teams.map((team) => formatTeam(team))
    );

  } catch (error) {
    console.error(
      "Team fetch error:",
      error.name
    );

    res.status(500).json({
      message: "Unable to fetch teams",
    });
  }
});

// GET SINGLE TEAM
router.get(
  "/:teamId",
  requireTeamMember,
  async (req, res) => {
    try {
      const team = await Team.findOne({
        _id: req.params.teamId,
        "members.user": getUserId(req),
      })
        .populate("owner", "name email")
        .populate("members.user", "name email");

      if (!team) {
        return res.status(404).json({
          message:
            "Team not found or access denied",
        });
      }

      res.json(formatTeam(team));

    } catch (error) {
      console.error(
        "Team fetch error:",
        error.name
      );

      res.status(500).json({
        message: "Unable to fetch team",
      });
    }
  }
);

// UPDATE TEAM DETAILS
router.put(
  "/:teamId",
  async (req, res, next) => {
    try {
      const validationError = validateTeamInput(
        req.body,
        true
      );

      if (validationError) {
        return res.status(400).json({
          message: validationError,
        });
      }

      const userId = getUserId(req);
      const { teamId } = req.params;

      const updates = {};

      if (Object.hasOwn(req.body, "name")) {
        updates.name = req.body.name.trim();
      }

      if (Object.hasOwn(req.body, "description")) {
        updates.description =
          req.body.description.trim();
      }

      const result = await runTransaction(
        async (session) => {
          // Verify current permissions
          const lockedTeam = await lockTeam(
            teamId,
            userId,
            session,
            ["Owner", "Admin"]
          );

          const previousTeam =
            lockedTeam.toObject();

          const team = await Team.findOneAndUpdate(
            { _id: lockedTeam._id },
            { $set: updates },
            {
              new: true,
              runValidators: true,
              session,
            }
          );

          if (!team) {
            throw new ApiError(
              404,
              "Team not found"
            );
          }

          const changedFields = Object.keys(
            updates
          ).filter((key) => {
            return (
              String(previousTeam[key] ?? "") !==
              String(team[key] ?? "")
            );
          });

          if (changedFields.length > 0) {
            await recordTeamActivity({
              req,
              team,
              action: "TEAM_UPDATED",
              description:
                `Updated team "${team.name}"`,
              metadata: {
                changedFields,
                previousName: previousTeam.name,
                newName: team.name,
              },
              session,
            });
          }

          return getTeamDetails(
            team._id,
            session
          );
        }
      );

      res.json(result);

    } catch (error) {
      return handleTransactionError(
        error,
        res,
        next
      );
    }
  }
);

// ADD TEAM MEMBER USING EMAIL
router.post(
  "/:teamId/members",
  async (req, res, next) => {
    try {
      const fieldError = validateFields(
        req.body,
        ["email"]
      );

      if (fieldError) {
        return res.status(400).json({
          message: fieldError,
        });
      }

      const { email } = req.body;

      if (!isValidEmail(email)) {
        return res.status(400).json({
          message: "Enter a valid email address",
        });
      }

      const actorId = getUserId(req);
      const { teamId } = req.params;

      const result = await runTransaction(
        async (session) => {
          // Verify current permissions
          const lockedTeam = await lockTeam(
            teamId,
            actorId,
            session,
            ["Owner", "Admin"]
          );

          const user = await User.findOne({
            email: email.trim().toLowerCase(),
          })
            .select("_id name")
            .session(session);

          if (!user) {
            throw new ApiError(
              404,
              "No registered user found with this email"
            );
          }

          const alreadyMember =
            lockedTeam.members.some(
              (member) =>
                member.user.toString() ===
                user._id.toString()
            );

          if (alreadyMember) {
            throw new ApiError(
              409,
              "User is already a member of this team"
            );
          }

          const team = await Team.findOneAndUpdate(
            {
              _id: lockedTeam._id,
              "members.user": {
                $ne: user._id,
              },
            },
            {
              $push: {
                members: {
                  user: user._id,
                  role: "Member",
                  joinedAt: new Date(),
                },
              },
            },
            {
              new: true,
              runValidators: true,
              session,
            }
          );

          if (!team) {
            throw new ApiError(
              409,
              "Unable to add team member"
            );
          }

          await recordTeamActivity({
            req,
            team,
            action: "MEMBER_ADDED",
            description:
              `Added ${user.name} to team "${team.name}"`,
            metadata: {
              memberId: user._id,
              memberName: user.name,
              role: "Member",
            },
            session,
          });

          const updatedTeam =
            await getTeamDetails(
              team._id,
              session
            );

          return {
            message: "Member added successfully",
            team: updatedTeam,
          };
        }
      );

      res.status(201).json(result);

    } catch (error) {
      return handleTransactionError(
        error,
        res,
        next
      );
    }
  }
);

// UPDATE MEMBER ROLE
router.put(
  "/:teamId/members/:userId",
  async (req, res, next) => {
    try {
      const fieldError = validateFields(
        req.body,
        ["role"]
      );

      if (fieldError) {
        return res.status(400).json({
          message: fieldError,
        });
      }

      const { role } = req.body;

      if (!["Admin", "Member"].includes(role)) {
        return res.status(400).json({
          message: "Role must be Admin or Member",
        });
      }

      const actorId = getUserId(req);
      const teamId = req.params.teamId;

      const targetUserId =
        req.params.userId.toLowerCase();

      const result = await runTransaction(
        async (session) => {
          // Only current Owner can change roles
          const lockedTeam = await lockTeam(
            teamId,
            actorId,
            session,
            ["Owner"]
          );

          if (
            lockedTeam.owner.toString() ===
            targetUserId
          ) {
            throw new ApiError(
              400,
              "The owner's role cannot be changed"
            );
          }

          const previousMember =
            lockedTeam.members.find(
              (member) =>
                member.user.toString() ===
                targetUserId
            );

          if (!previousMember) {
            throw new ApiError(
              404,
              "Member not found"
            );
          }

          if (previousMember.role === "Owner") {
            throw new ApiError(
              400,
              "The owner's role cannot be changed"
            );
          }

          const previousRole =
            previousMember.role;

          // Avoid unnecessary role changes
          if (previousRole === role) {
            return {
              message:
                "Member role updated successfully",
              team: await getTeamDetails(
                lockedTeam._id,
                session
              ),
            };
          }

          const team = await Team.findOneAndUpdate(
            {
              _id: lockedTeam._id,
              owner: {
                $ne: targetUserId,
              },
              "members.user": targetUserId,
            },
            {
              $set: {
                "members.$[member].role": role,
              },
            },
            {
              arrayFilters: [
                {
                  "member.user": targetUserId,
                  "member.role": {
                    $ne: "Owner",
                  },
                },
              ],
              new: true,
              runValidators: true,
              session,
            }
          );

          if (!team) {
            throw new ApiError(
              404,
              "Member not found or access denied"
            );
          }

          const memberUser = await User.findById(
            targetUserId
          )
            .select("name")
            .session(session);

          const memberName =
            memberUser?.name || "Team member";

          await recordTeamActivity({
            req,
            team,
            action: "MEMBER_ROLE_CHANGED",
            description:
              `Changed ${memberName}'s role to ${role} in "${team.name}"`,
            metadata: {
              memberId: targetUserId,
              memberName,
              previousRole,
              newRole: role,
            },
            session,
          });

          return {
            message:
              "Member role updated successfully",
            team: await getTeamDetails(
              team._id,
              session
            ),
          };
        }
      );

      res.json(result);

    } catch (error) {
      return handleTransactionError(
        error,
        res,
        next
      );
    }
  }
);

// REMOVE MEMBER AND UNASSIGN TASKS
router.delete(
  "/:teamId/members/:userId",
  async (req, res, next) => {
    try {
      const actorId = getUserId(req);
      const teamId = req.params.teamId;

      const targetUserId =
        req.params.userId.toLowerCase();

      const result = await runTransaction(
        async (session) => {
          // Coordinate team membership and task writes
          const lockedTeam = await lockTeam(
            teamId,
            actorId,
            session,
            ["Owner", "Admin"]
          );

          if (
            lockedTeam.owner.toString() ===
            targetUserId
          ) {
            throw new ApiError(
              400,
              "The team owner cannot be removed"
            );
          }

          const actorMembership =
            lockedTeam.members.find(
              (member) =>
                member.user.toString() ===
                actorId.toString()
            );

          if (!actorMembership) {
            throw new ApiError(
              403,
              "Team access denied"
            );
          }

          const targetMember =
            lockedTeam.members.find(
              (member) =>
                member.user.toString() ===
                targetUserId
            );

          if (!targetMember) {
            throw new ApiError(
              404,
              "Member not found"
            );
          }

          const allowedTargetRoles =
            actorMembership.role === "Owner"
              ? ["Admin", "Member"]
              : ["Member"];

          if (
            !allowedTargetRoles.includes(
              targetMember.role
            )
          ) {
            throw new ApiError(
              403,
              "You do not have permission to remove this member"
            );
          }

          // REMOVE TEAM MEMBER
          const team = await Team.findOneAndUpdate(
            {
              _id: lockedTeam._id,
              owner: {
                $ne: targetUserId,
              },
              members: {
                $elemMatch: {
                  user: targetUserId,
                  role: {
                    $in: allowedTargetRoles,
                  },
                },
              },
            },
            {
              $pull: {
                members: {
                  user: targetUserId,
                  role: {
                    $in: allowedTargetRoles,
                  },
                },
              },
            },
            {
              new: true,
              session,
            }
          );

          if (!team) {
            throw new ApiError(
              403,
              "Member removal not permitted"
            );
          }

          const removedUser = await User.findById(
            targetUserId
          )
            .select("name")
            .session(session);

          const memberName =
            removedUser?.name || "Team member";

          // FIND ALL TEAM PROJECTS
          const projects = await Project.find({
            team: team._id,
          })
            .select("_id")
            .session(session);

          const projectIds = projects.map(
            (project) => project._id
          );

          // UNASSIGN ALL TASKS FROM REMOVED MEMBER
          const taskResult = await Task.updateMany(
            {
              project: {
                $in: projectIds,
              },
              assignedTo: targetUserId,
            },
            {
              $set: {
                assignedTo: null,
              },
            },
            { session }
          );

          const unassignedTasks =
            taskResult.modifiedCount;

          await recordTeamActivity({
            req,
            team,
            action: "MEMBER_REMOVED",
            description:
              `Removed ${memberName} from team "${team.name}"`,
            metadata: {
              memberId: targetUserId,
              memberName,
              unassignedTasks,
            },
            session,
          });

          const updatedTeam =
            await getTeamDetails(
              team._id,
              session
            );

          return {
            message: "Member removed successfully",
            unassignedTasks,
            team: updatedTeam,
          };
        }
      );

      res.json(result);

    } catch (error) {
      return handleTransactionError(
        error,
        res,
        next
      );
    }
  }
);

// DELETE TEAM, SHARED PROJECTS AND TASKS
router.delete(
  "/:teamId",
  async (req, res, next) => {
    try {
      const userId = getUserId(req);
      const { teamId } = req.params;

      const result = await runTransaction(
        async (session) => {
          // Coordinate all team-related writes
          const lockedTeam = await lockTeam(
            teamId,
            userId,
            session,
            ["Owner"]
          );

          if (
            lockedTeam.owner.toString() !==
            userId.toString()
          ) {
            throw new ApiError(
              403,
              "Only the team owner can delete this team"
            );
          }

          // DELETE TEAM
          const team = await Team.findOneAndDelete(
            {
              _id: lockedTeam._id,
              owner: userId,
            },
            { session }
          );

          if (!team) {
            throw new ApiError(
              404,
              "Team not found"
            );
          }

          // FIND TEAM PROJECTS
          const projects = await Project.find({
            team: team._id,
          })
            .select("_id")
            .session(session);

          const projectIds = projects.map(
            (project) => project._id
          );

          // DELETE ASSOCIATED TASKS
          const taskResult = await Task.deleteMany(
            {
              project: {
                $in: projectIds,
              },
            },
            { session }
          );

          const deletedTasks =
            taskResult.deletedCount;

          // DELETE ASSOCIATED PROJECTS
          const projectResult =
            await Project.deleteMany(
              {
                team: team._id,
              },
              { session }
            );

          const deletedProjects =
            projectResult.deletedCount;

          await recordTeamActivity({
            req,
            team,
            action: "TEAM_DELETED",
            description:
              `Deleted team "${team.name}"`,
            metadata: {
              deletedProjects,
              deletedTasks,
            },
            session,
          });

          return {
            message: "Team deleted successfully",
            deletedProjects,
            deletedTasks,
          };
        }
      );

      res.json(result);

    } catch (error) {
      return handleTransactionError(
        error,
        res,
        next
      );
    }
  }
);

module.exports = router;