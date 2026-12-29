const express = require("express");
const mongoose = require("mongoose");

const Project = require("../models/Project");
const Task = require("../models/Task");
const Team = require("../models/Team");

const protect = require("../middleware/authMiddleware");
const logActivity = require("../utils/activityLogger");

const {
  getUserId,
} = require("../middleware/teamMiddleware");

const {
  getAccessibleProjectFilter,
  requireProjectAccess,
} = require("../middleware/projectMiddleware");

const {
  isValidText,
  isValidOptionalText,
  isValidId,
  isValidPriority,
  isValidProjectStatus,
  isValidDeadline,
} = require("../utils/validation");

const {
  ApiError,
  runTransaction,
  handleTransactionError,
} = require("../utils/transaction");

const {
  lockTeam,
  lockProject,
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

// VALIDATE PROJECT INPUT
function validateProjectInput(body, isUpdate = false) {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return "Invalid request body";
  }

  const allowedFields = [
    "name",
    "description",
    "status",
    "priority",
    "deadline",
  ];

  if (!isUpdate) {
    allowedFields.push("team");
  }

  const invalidFields = Object.keys(body).filter(
    (key) => !allowedFields.includes(key)
  );

  if (invalidFields.length > 0) {
    return "Request contains unsupported fields";
  }

  if (isUpdate && Object.keys(body).length === 0) {
    return "No project fields provided";
  }

  if (
    !isUpdate ||
    Object.hasOwn(body, "name")
  ) {
    if (!isValidText(body.name, 100)) {
      return "Project name must contain 1 to 100 characters";
    }
  }

  if (Object.hasOwn(body, "description")) {
    if (!isValidOptionalText(body.description, 2000)) {
      return "Project description must not exceed 2000 characters";
    }
  }

  if (Object.hasOwn(body, "status")) {
    if (!isValidProjectStatus(body.status)) {
      return "Invalid project status";
    }
  }

  if (Object.hasOwn(body, "priority")) {
    if (!isValidPriority(body.priority)) {
      return "Invalid project priority";
    }
  }

  if (Object.hasOwn(body, "deadline")) {
    if (!isValidDeadline(body.deadline)) {
      return "Deadline must be a valid date in YYYY-MM-DD format";
    }
  }

  if (
    !isUpdate &&
    Object.hasOwn(body, "team") &&
    body.team !== null &&
    body.team !== ""
  ) {
    if (!isValidId(body.team)) {
      return "Invalid team ID";
    }
  }

  return null;
}

// EXTRACT ALLOWED PROJECT FIELDS
function projectFields(body) {
  const fields = [
    "name",
    "description",
    "status",
    "priority",
    "deadline",
  ];

  const result = Object.fromEntries(
    fields
      .filter((key) => Object.hasOwn(body, key))
      .map((key) => [key, body[key]])
  );

  if (typeof result.name === "string") {
    result.name = result.name.trim();
  }

  if (typeof result.description === "string") {
    result.description = result.description.trim();
  }

  if (result.deadline === "") {
    result.deadline = null;
  }

  return result;
}

// FORMAT SAFE PROJECT RESPONSE
function formatProject(project, role) {
  const data = project.toObject();

  // Do not expose internal concurrency counter
  delete data.revision;

  return {
    ...data,
    myRole: role,
    canManage: ["Owner", "Admin"].includes(role),
    isShared: Boolean(project.team),
  };
}

// CREATE PROJECT
router.post("/", async (req, res, next) => {
  try {
    const validationError = validateProjectInput(
      req.body
    );

    if (validationError) {
      return res.status(400).json({
        message: validationError,
      });
    }

    const userId = getUserId(req);
    const { team } = req.body;
    const fields = projectFields(req.body);

    const result = await runTransaction(
      async (session) => {
        let teamId = null;
        let role = "Owner";
        let teamName = null;

        // SHARED PROJECT
        if (
          team !== undefined &&
          team !== null &&
          team !== ""
        ) {
          const selectedTeam = await Team.findOne({
            _id: team,
            "members.user": userId,
          }).session(session);

          if (!selectedTeam) {
            throw new ApiError(
              404,
              "Team not found or access denied"
            );
          }

          // Verify permissions and coordinate team writes
          const lockedTeam = await lockTeam(
            team,
            userId,
            session,
            ["Owner", "Admin"]
          );

          const membership = lockedTeam.members.find(
            (member) =>
              member.user.toString() ===
              userId.toString()
          );

          if (!membership) {
            throw new ApiError(
              403,
              "Team access denied"
            );
          }

          teamId = lockedTeam._id;
          teamName = lockedTeam.name;
          role = membership.role;
        }

        // CREATE PROJECT INSIDE TRANSACTION
        const [project] = await Project.create(
          [
            {
              ...fields,
              owner: userId,
              team: teamId,
            },
          ],
          { session }
        );

        // RECORD ACTIVITY INSIDE TRANSACTION
        await logActivity({
          user: userId,
          action: "PROJECT_CREATED",
          description: `Created project "${project.name}"`,
          project: project._id,
          team: project.team || null,
          metadata: {
            projectName: project.name,
            status: project.status,
            priority: project.priority,
          },
          session,
        });

        return {
          ...formatProject(project, role),
          teamName,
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
});

// GET ALL ACCESSIBLE PROJECTS
router.get("/", async (req, res) => {
  try {
    const userId = getUserId(req);

    const filter =
      await getAccessibleProjectFilter(userId);

    const projects = await Project.find(filter)
      .sort({ createdAt: -1 });

    const teams = await Team.find({
      "members.user": userId,
    });

    const teamMap = new Map(
      teams.map((team) => [
        team._id.toString(),
        team,
      ])
    );

    const result = [];

    for (const project of projects) {
      // PERSONAL PROJECT
      if (!project.team) {
        if (
          project.owner.toString() !==
          userId.toString()
        ) {
          continue;
        }

        result.push({
          ...formatProject(project, "Owner"),
          teamName: null,
        });

        continue;
      }

      // SHARED PROJECT
      const team = teamMap.get(
        project.team.toString()
      );

      if (!team) continue;

      const membership = team.members.find(
        (member) =>
          member.user.toString() ===
          userId.toString()
      );

      if (!membership) continue;

      if (
        !["Owner", "Admin", "Member"].includes(
          membership.role
        )
      ) {
        continue;
      }

      result.push({
        ...formatProject(
          project,
          membership.role
        ),
        teamName: team.name,
      });
    }

    res.json(result);

  } catch (error) {
    console.error(
      "Project fetch error:",
      error.name
    );

    res.status(500).json({
      message: "Unable to fetch projects",
    });
  }
});

// GET SINGLE PROJECT
router.get(
  "/:id",
  requireProjectAccess,
  async (req, res) => {
    res.json({
      ...formatProject(
        req.project,
        req.projectRole
      ),
      teamName: req.projectTeam?.name || null,
    });
  }
);

// UPDATE PROJECT
router.put("/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid project ID",
      });
    }

    const validationError = validateProjectInput(
      req.body,
      true
    );

    if (validationError) {
      return res.status(400).json({
        message: validationError,
      });
    }

    const userId = getUserId(req);
    const updates = projectFields(req.body);

    const result = await runTransaction(
      async (session) => {
        // Recheck permissions inside transaction
        const access = await lockProject(
          id,
          userId,
          session
        );

        if (!access.canManage) {
          throw new ApiError(
            403,
            "You do not have permission to manage this project"
          );
        }

        const previousProject =
          access.project.toObject();

        // UPDATE PROJECT
        const project =
          await Project.findOneAndUpdate(
            {
              _id: access.project._id,
              team: access.project.team || null,
              owner: access.project.owner,
            },
            {
              $set: updates,
            },
            {
              new: true,
              runValidators: true,
              session,
            }
          );

        if (!project) {
          throw new ApiError(
            404,
            "Project not found"
          );
        }

        const changedFields = Object.keys(
          updates
        ).filter((key) => {
          return (
            String(previousProject[key] ?? "") !==
            String(project[key] ?? "")
          );
        });

        // RECORD ONLY ACTUAL CHANGES
        if (changedFields.length > 0) {
          await logActivity({
            user: userId,
            action: "PROJECT_UPDATED",
            description: `Updated project "${project.name}"`,
            project: project._id,
            team: project.team || null,
            metadata: {
              projectName: project.name,
              changedFields,
              previousStatus:
                previousProject.status,
              newStatus: project.status,
            },
            session,
          });
        }

        return {
          ...formatProject(
            project,
            access.role
          ),
          teamName: access.team?.name || null,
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
});

// DELETE PROJECT AND ASSOCIATED TASKS
router.delete("/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid project ID",
      });
    }

    const userId = getUserId(req);

    const result = await runTransaction(
      async (session) => {
        // Recheck permissions and coordinate writes
        const access = await lockProject(
          id,
          userId,
          session
        );

        if (!access.canManage) {
          throw new ApiError(
            403,
            "You do not have permission to delete this project"
          );
        }

        // DELETE PROJECT
        const project =
          await Project.findOneAndDelete(
            {
              _id: access.project._id,
              team: access.project.team || null,
              owner: access.project.owner,
            },
            { session }
          );

        if (!project) {
          throw new ApiError(
            404,
            "Project not found"
          );
        }

        // DELETE ASSOCIATED TASKS
        const taskResult = await Task.deleteMany(
          {
            project: project._id,
          },
          { session }
        );

        const deletedTasks =
          taskResult.deletedCount;

        // RECORD DELETION INSIDE TRANSACTION
        await logActivity({
          user: userId,
          action: "PROJECT_DELETED",
          description: `Deleted project "${project.name}"`,
          project: project._id,
          team: project.team || null,
          metadata: {
            projectName: project.name,
            deletedTasks,
          },
          session,
        });

        return {
          message: "Project deleted successfully",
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
});

module.exports = router;