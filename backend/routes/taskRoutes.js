const express = require("express");
const mongoose = require("mongoose");

const Task = require("../models/Task");
const Project = require("../models/Project");

const protect = require("../middleware/authMiddleware");
const logActivity = require("../utils/activityLogger");

const {
  getUserId,
} = require("../middleware/teamMiddleware");

const {
  getAccessibleProjectFilter,
  getProjectAccess,
} = require("../middleware/projectMiddleware");

const {
  isValidText,
  isValidOptionalText,
  isValidId,
  isValidPriority,
  isValidTaskStatus,
  isValidDeadline,
} = require("../utils/validation");

const {
  ApiError,
  runTransaction,
  handleTransactionError,
} = require("../utils/transaction");

const {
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

// VALIDATE REQUEST BODY
function isValidBody(body) {
  return (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body)
  );
}

// VALIDATE TASK INPUT
function validateTaskInput(body, isUpdate = false) {
  if (!isValidBody(body)) {
    return "Invalid request body";
  }

  const allowedFields = [
    "title",
    "description",
    "status",
    "priority",
    "deadline",
    "assignedTo",
  ];

  if (!isUpdate) {
    allowedFields.push("project");
  }

  if (
    Object.keys(body).some(
      (key) => !allowedFields.includes(key)
    )
  ) {
    return "Request contains unsupported fields";
  }

  if (isUpdate && Object.keys(body).length === 0) {
    return "No task fields provided";
  }

  if (!isUpdate || Object.hasOwn(body, "title")) {
    if (!isValidText(body.title, 150)) {
      return "Task title must contain 1 to 150 characters";
    }
  }

  if (Object.hasOwn(body, "description")) {
    if (!isValidOptionalText(body.description, 2000)) {
      return "Task description must not exceed 2000 characters";
    }
  }

  if (Object.hasOwn(body, "status")) {
    if (!isValidTaskStatus(body.status)) {
      return "Invalid task status";
    }
  }

  if (Object.hasOwn(body, "priority")) {
    if (!isValidPriority(body.priority)) {
      return "Invalid task priority";
    }
  }

  if (Object.hasOwn(body, "deadline")) {
    if (!isValidDeadline(body.deadline)) {
      return "Deadline must be a valid date in YYYY-MM-DD format";
    }
  }

  if (!isUpdate && !isValidId(body.project)) {
    return "Invalid project ID";
  }

  if (
    Object.hasOwn(body, "assignedTo") &&
    body.assignedTo !== null &&
    body.assignedTo !== ""
  ) {
    if (!isValidId(body.assignedTo)) {
      return "Invalid assigned user ID";
    }
  }

  return null;
}

// EXTRACT ALLOWED TASK FIELDS
function taskFields(body) {
  const fields = [
    "title",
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

  if (typeof result.title === "string") {
    result.title = result.title.trim();
  }

  if (typeof result.description === "string") {
    result.description = result.description.trim();
  }

  if (result.deadline === "") {
    result.deadline = null;
  }

  return result;
}

// VALIDATE TASK ASSIGNEE
function validateAssignee(access, assignedTo) {
  if (
    assignedTo === null ||
    assignedTo === undefined ||
    assignedTo === ""
  ) {
    return null;
  }

  if (!isValidId(assignedTo)) {
    throw new ApiError(
      400,
      "Invalid assigned user ID"
    );
  }

  const normalizedId = assignedTo.toLowerCase();

  // PERSONAL PROJECT
  if (access.isPersonal) {
    if (
      access.project.owner.toString() !== normalizedId
    ) {
      throw new ApiError(
        400,
        "Personal tasks can only be assigned to the project owner"
      );
    }

    return normalizedId;
  }

  // SHARED PROJECT
  const isMember = access.team.members.some(
    (member) =>
      member.user.toString() === normalizedId
  );

  if (!isMember) {
    throw new ApiError(
      400,
      "Tasks can only be assigned to members of this team"
    );
  }

  return normalizedId;
}

// FORMAT TASK RESPONSE
function formatTask(task, access, userId) {
  const data = task.toObject();

  const assignedUserId =
    task.assignedTo?._id || task.assignedTo;

  const isAssignedToMe =
    Boolean(assignedUserId) &&
    assignedUserId.toString() === userId.toString();

  return {
    ...data,
    myRole: access.role,
    canManage: access.canManage,
    canUpdateStatus:
      access.canManage || isAssignedToMe,
    isAssignedToMe,
    isShared: !access.isPersonal,
  };
}

// POPULATE TASK ASSIGNEE
async function populateAssignee(task, session) {
  await task.populate({
    path: "assignedTo",
    select: "name email",
    options: {
      session,
    },
  });

  return task;
}

// RECORD TASK ACTIVITY
async function recordTaskActivity({
  userId,
  task,
  access,
  action,
  description,
  metadata = {},
  session,
}) {
  return logActivity({
    user: userId,
    action,
    description,
    project: access.project._id,
    task: task._id,
    team: access.project.team || null,
    metadata: {
      taskTitle: task.title,
      projectName: access.project.name,
      ...metadata,
    },
    session,
  });
}

// FIND TASK AND COORDINATE PROJECT WRITES
async function getLockedTask(
  taskId,
  userId,
  session
) {
  const existingTask = await Task.findById(
    taskId
  ).session(session);

  if (!existingTask) {
    throw new ApiError(
      404,
      "Task not found"
    );
  }

  // Coordinate team and project writes
  const access = await lockProject(
    existingTask.project,
    userId,
    session
  );

  // Retrieve task inside the same transaction
  const task = await Task.findOne({
    _id: taskId,
    project: access.project._id,
  }).session(session);

  if (!task) {
    throw new ApiError(
      404,
      "Task not found"
    );
  }

  return {
    task,
    access,
  };
}

// CREATE TASK
router.post("/", async (req, res, next) => {
  try {
    const validationError = validateTaskInput(
      req.body
    );

    if (validationError) {
      return res.status(400).json({
        message: validationError,
      });
    }

    const userId = getUserId(req);

    const {
      project,
      assignedTo,
    } = req.body;

    const fields = taskFields(req.body);

    const result = await runTransaction(
      async (session) => {
        // Verify project access inside transaction
        const access = await lockProject(
          project,
          userId,
          session
        );

        if (!access.canManage) {
          throw new ApiError(
            403,
            "Only Owners and Admins can create tasks"
          );
        }

        // Verify current team membership
        const assignee = validateAssignee(
          access,
          assignedTo
        );

        // CREATE TASK
        const [task] = await Task.create(
          [
            {
              ...fields,
              project: access.project._id,
              owner: userId,
              assignedTo: assignee,
              completedAt:
                fields.status === "Done"
                  ? new Date()
                  : null,
            },
          ],
          { session }
        );

        await populateAssignee(task, session);

        // RECORD TASK CREATION
        await recordTaskActivity({
          userId,
          task,
          access,
          action: "TASK_CREATED",
          description: `Created task "${task.title}"`,
          metadata: {
            status: task.status,
            priority: task.priority,
          },
          session,
        });

        // RECORD INITIAL ASSIGNMENT
        if (task.assignedTo) {
          await recordTaskActivity({
            userId,
            task,
            access,
            action: "TASK_ASSIGNED",
            description:
              `Assigned "${task.title}" to ${task.assignedTo.name}`,
            metadata: {
              previousAssignee: null,
              newAssignee: task.assignedTo._id,
              assigneeName: task.assignedTo.name,
            },
            session,
          });
        }

        // RECORD INITIAL COMPLETION
        if (task.status === "Done") {
          await recordTaskActivity({
            userId,
            task,
            access,
            action: "TASK_COMPLETED",
            description:
              `Completed task "${task.title}"`,
            metadata: {
              completedAt: task.completedAt,
            },
            session,
          });
        }

        return formatTask(
          task,
          access,
          userId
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

// GET ALL ACCESSIBLE TASKS
router.get("/", async (req, res) => {
  try {
    const userId = getUserId(req);

    const filter =
      await getAccessibleProjectFilter(userId);

    const projects = await Project.find(
      filter
    ).select("_id");

    const projectIds = projects.map(
      (project) => project._id
    );

    const accessMap = new Map();

    await Promise.all(
      projectIds.map(async (projectId) => {
        const access = await getProjectAccess(
          projectId,
          userId
        );

        if (access) {
          accessMap.set(
            projectId.toString(),
            access
          );
        }
      })
    );

    const tasks = await Task.find({
      project: { $in: projectIds },
    })
      .populate("assignedTo", "name email")
      .sort({ createdAt: -1 });

    const result = [];

    for (const task of tasks) {
      const access = accessMap.get(
        task.project.toString()
      );

      if (!access) continue;

      result.push(
        formatTask(task, access, userId)
      );
    }

    res.json(result);

  } catch (error) {
    console.error(
      "Task fetch error:",
      error.name
    );

    res.status(500).json({
      message: "Unable to fetch tasks",
    });
  }
});

// GET TASKS BY PROJECT
router.get(
  "/project/:projectId",
  async (req, res) => {
    try {
      const userId = getUserId(req);
      const { projectId } = req.params;

      if (!isValidId(projectId)) {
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
          message:
            "Project not found or access denied",
        });
      }

      const tasks = await Task.find({
        project: projectId,
      })
        .populate("assignedTo", "name email")
        .sort({ createdAt: -1 });

      res.json(
        tasks.map((task) =>
          formatTask(task, access, userId)
        )
      );

    } catch (error) {
      console.error(
        "Project task fetch error:",
        error.name
      );

      res.status(500).json({
        message: "Unable to fetch project tasks",
      });
    }
  }
);

// UPDATE TASK
router.put("/:id", async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid task ID",
      });
    }

    if (!isValidBody(req.body)) {
      return res.status(400).json({
        message: "Invalid request body",
      });
    }

    const result = await runTransaction(
      async (session) => {
        // Retrieve task and verify current permissions
        const {
          task,
          access,
        } = await getLockedTask(
          id,
          userId,
          session
        );

        const isAssignedToMe =
          task.assignedTo &&
          task.assignedTo.toString() ===
            userId.toString();

        // MEMBER PERMISSIONS
        if (!access.canManage) {
          if (!isAssignedToMe) {
            throw new ApiError(
              403,
              "You can only update your assigned tasks"
            );
          }

          const requestedFields =
            Object.keys(req.body);

          if (
            requestedFields.length !== 1 ||
            requestedFields[0] !== "status"
          ) {
            throw new ApiError(
              403,
              "Members can only update task status"
            );
          }
        }

        // VALIDATE UPDATE FIELDS
        const validationError =
          validateTaskInput(
            req.body,
            true
          );

        if (validationError) {
          throw new ApiError(
            400,
            validationError
          );
        }

        const previousTask = task.toObject();

        const previousStatus = task.status;

        const previousAssignee =
          task.assignedTo?.toString() || null;

        const updates = access.canManage
          ? taskFields(req.body)
          : { status: req.body.status };

        for (const [key, value] of Object.entries(
          updates
        )) {
          task[key] = value;
        }

        // UPDATE ASSIGNMENT
        if (
          access.canManage &&
          Object.hasOwn(req.body, "assignedTo")
        ) {
          task.assignedTo = validateAssignee(
            access,
            req.body.assignedTo
          );
        }

        const newAssignee =
          task.assignedTo?.toString() || null;

        // MANAGE COMPLETION TIMESTAMP
        if (task.status === "Done") {
          if (
            previousStatus !== "Done" ||
            !task.completedAt
          ) {
            task.completedAt = new Date();
          }
        } else {
          task.completedAt = null;
        }

        // SAVE INSIDE TRANSACTION
        await task.save({ session });

        await populateAssignee(
          task,
          session
        );

        // DETECT GENERAL TASK CHANGES
        const changedFields = [
          "title",
          "description",
          "priority",
          "deadline",
        ].filter((key) => {
          return (
            String(previousTask[key] ?? "") !==
            String(task[key] ?? "")
          );
        });

        // RECORD GENERAL TASK UPDATE
        if (changedFields.length > 0) {
          await recordTaskActivity({
            userId,
            task,
            access,
            action: "TASK_UPDATED",
            description:
              `Updated task "${task.title}"`,
            metadata: {
              changedFields,
            },
            session,
          });
        }

        // RECORD ASSIGNMENT CHANGE
        if (previousAssignee !== newAssignee) {
          const description = task.assignedTo
            ? `Assigned "${task.title}" to ${task.assignedTo.name}`
            : `Unassigned task "${task.title}"`;

          await recordTaskActivity({
            userId,
            task,
            access,
            action: "TASK_ASSIGNED",
            description,
            metadata: {
              previousAssignee,
              newAssignee,
              assigneeName:
                task.assignedTo?.name || null,
            },
            session,
          });
        }

        // RECORD STATUS CHANGE
        if (previousStatus !== task.status) {
          if (task.status === "Done") {
            await recordTaskActivity({
              userId,
              task,
              access,
              action: "TASK_COMPLETED",
              description:
                `Completed task "${task.title}"`,
              metadata: {
                previousStatus,
                newStatus: task.status,
                completedAt: task.completedAt,
              },
              session,
            });

          } else {
            await recordTaskActivity({
              userId,
              task,
              access,
              action: "TASK_STATUS_CHANGED",
              description:
                `Moved "${task.title}" from ${previousStatus} to ${task.status}`,
              metadata: {
                previousStatus,
                newStatus: task.status,
              },
              session,
            });
          }
        }

        return formatTask(
          task,
          access,
          userId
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
});

// DELETE TASK
router.delete("/:id", async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid task ID",
      });
    }

    const result = await runTransaction(
      async (session) => {
        // Verify current access inside transaction
        const {
          task,
          access,
        } = await getLockedTask(
          id,
          userId,
          session
        );

        if (!access.canManage) {
          throw new ApiError(
            403,
            "Only Owners and Admins can delete tasks"
          );
        }

        // DELETE TASK
        const deletedTask =
          await Task.findOneAndDelete(
            {
              _id: id,
              project: task.project,
            },
            { session }
          );

        if (!deletedTask) {
          throw new ApiError(
            404,
            "Task not found"
          );
        }

        // RECORD TASK DELETION
        await recordTaskActivity({
          userId,
          task: deletedTask,
          access,
          action: "TASK_DELETED",
          description:
            `Deleted task "${deletedTask.title}"`,
          metadata: {
            status: deletedTask.status,
            priority: deletedTask.priority,
          },
          session,
        });

        return {
          message: "Task deleted successfully",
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