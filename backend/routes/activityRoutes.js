const express = require("express");
const mongoose = require("mongoose");

const Activity = require("../models/Activity");
const Team = require("../models/Team");
const Project = require("../models/Project");

const protect = require("../middleware/authMiddleware");

const {
  getUserId,
} = require("../middleware/teamMiddleware");

const {
  isValidId,
} = require("../utils/validation");

const router = express.Router();

router.use(protect);

// ACTIVITY CATEGORIES
const ACTIVITY_CATEGORIES = {
  projects: [
    "PROJECT_CREATED",
    "PROJECT_UPDATED",
    "PROJECT_DELETED",
  ],

  tasks: [
    "TASK_CREATED",
    "TASK_UPDATED",
    "TASK_DELETED",
    "TASK_ASSIGNED",
    "TASK_STATUS_CHANGED",
    "TASK_COMPLETED",
  ],

  teams: [
    "TEAM_CREATED",
    "TEAM_UPDATED",
    "TEAM_DELETED",
    "MEMBER_ADDED",
    "MEMBER_REMOVED",
    "MEMBER_ROLE_CHANGED",
  ],
};

const ALL_ACTIONS = Object.values(
  ACTIVITY_CATEGORIES
).flat();

// VALIDATE USER SESSION
router.use((req, res, next) => {
  if (!mongoose.isValidObjectId(getUserId(req))) {
    return res.status(401).json({
      message: "Invalid user session",
    });
  }

  next();
});

// BUILD ACTIVITY ACCESS FILTER
async function getActivityAccessFilter(userId) {
  const objectUserId =
    new mongoose.Types.ObjectId(userId);

  // Find current team memberships
  const teams = await Team.find({
    "members.user": objectUserId,
  })
    .select("_id")
    .lean();

  const teamIds = teams.map(
    (team) => team._id
  );

  // Find accessible projects
  const projects = await Project.find({
    $or: [
      {
        owner: objectUserId,
        team: null,
      },
      {
        team: { $in: teamIds },
      },
    ],
  })
    .select("_id")
    .lean();

  const projectIds = projects.map(
    (project) => project._id
  );

  return {
    $or: [
      {
        user: objectUserId,
        team: null,
      },
      {
        team: { $in: teamIds },
      },
      {
        team: null,
        project: { $in: projectIds },
      },
    ],
  };
}

// VALIDATE PAGINATION
function parsePagination(value, fallback, max) {
  if (value === undefined) {
    return fallback;
  }

  if (
    typeof value !== "string" ||
    !/^\d+$/.test(value)
  ) {
    return null;
  }

  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number < 1 ||
    number > max
  ) {
    return null;
  }

  return number;
}

// GET ACTIVITY STATISTICS
router.get("/stats", async (req, res, next) => {
  try {
    const userId = getUserId(req);

    const accessFilter =
      await getActivityAccessFilter(userId);

    // Count activities by action
    const results = await Activity.aggregate([
      {
        $match: accessFilter,
      },
      {
        $group: {
          _id: "$action",
          count: { $sum: 1 },
        },
      },
    ]);

    const stats = {
      total: 0,
      projects: 0,
      tasks: 0,
      teams: 0,
      byAction: {},
    };

    // Initialize every action with zero
    for (const action of ALL_ACTIONS) {
      stats.byAction[action] = 0;
    }

    // Calculate category totals
    for (const result of results) {
      const action = result._id;
      const count = result.count;

      stats.total += count;

      if (ALL_ACTIONS.includes(action)) {
        stats.byAction[action] = count;
      }

      for (const [category, actions] of Object.entries(
        ACTIVITY_CATEGORIES
      )) {
        if (actions.includes(action)) {
          stats[category] += count;
          break;
        }
      }
    }

    res.json(stats);

  } catch (error) {
    next(error);
  }
});

// GET ACCESSIBLE ACTIVITIES
router.get("/", async (req, res, next) => {
  try {
    const userId = getUserId(req);

    const {
      project,
      team,
      action,
      category,
    } = req.query;

    // VALIDATE PROJECT FILTER
    if (
      project !== undefined &&
      !isValidId(project)
    ) {
      return res.status(400).json({
        message: "Invalid project ID",
      });
    }

    // VALIDATE TEAM FILTER
    if (
      team !== undefined &&
      !isValidId(team)
    ) {
      return res.status(400).json({
        message: "Invalid team ID",
      });
    }

    // VALIDATE ACTION FILTER
    if (
      action !== undefined &&
      (
        typeof action !== "string" ||
        !ALL_ACTIONS.includes(action)
      )
    ) {
      return res.status(400).json({
        message: "Invalid activity action",
      });
    }

    // VALIDATE CATEGORY FILTER
    let normalizedCategory = "all";

    if (category !== undefined) {
      if (typeof category !== "string") {
        return res.status(400).json({
          message: "Invalid activity category",
        });
      }

      normalizedCategory =
        category.toLowerCase();

      if (
        normalizedCategory !== "all" &&
        !Object.hasOwn(
          ACTIVITY_CATEGORIES,
          normalizedCategory
        )
      ) {
        return res.status(400).json({
          message: "Invalid activity category",
        });
      }
    }

    // VALIDATE PAGINATION
    const page = parsePagination(
      req.query.page,
      1,
      10000
    );

    const limit = parsePagination(
      req.query.limit,
      20,
      100
    );

    if (page === null || limit === null) {
      return res.status(400).json({
        message: "Invalid pagination parameters",
      });
    }

    // VERIFY ACTIVITY ACCESS
    const accessFilter =
      await getActivityAccessFilter(userId);

    const conditions = [accessFilter];

    // FILTER BY PROJECT
    if (project !== undefined) {
      conditions.push({
        project:
          new mongoose.Types.ObjectId(project),
      });
    }

    // FILTER BY TEAM
    if (team !== undefined) {
      conditions.push({
        team:
          new mongoose.Types.ObjectId(team),
      });
    }

    // FILTER BY CATEGORY
    if (normalizedCategory !== "all") {
      conditions.push({
        action: {
          $in: ACTIVITY_CATEGORIES[
            normalizedCategory
          ],
        },
      });
    }

    // FILTER BY SPECIFIC ACTION
    if (action !== undefined) {
      conditions.push({
        action,
      });
    }

    const filter = {
      $and: conditions,
    };

    // FETCH PAGINATED RESULTS AND TOTAL COUNT
    const [activities, total] =
      await Promise.all([
        Activity.find(filter)
          .populate("user", "name")
          .populate("project", "name")
          .populate("task", "title")
          .populate("team", "name")
          .sort({
            createdAt: -1,
            _id: -1,
          })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),

        Activity.countDocuments(filter),
      ]);

    res.json({
      activities,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(
          total / limit
        ),
      },
    });

  } catch (error) {
    next(error);
  }
});

module.exports = router;