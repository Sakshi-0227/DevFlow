"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000";

type Activity = {
  _id: string;
  user: {
    _id: string;
    name: string;
  } | null;
  action: string;
  description: string;
  project: {
    _id: string;
    name: string;
  } | null;
  task: {
    _id: string;
    title: string;
  } | null;
  team: {
    _id: string;
    name: string;
  } | null;
  metadata?: {
    projectName?: string;
    taskTitle?: string;
    teamName?: string;
    memberName?: string;
    previousStatus?: string;
    newStatus?: string;
    previousRole?: string;
    newRole?: string;
    assigneeName?: string;
    unassignedTasks?: number;
    deletedProjects?: number;
    deletedTasks?: number;
    changedFields?: string[];
  };
  createdAt: string;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type ActivityStats = {
  total: number;
  projects: number;
  tasks: number;
  teams: number;
  byAction: Record<string, number>;
};

type ActivityResponse = {
  activities: Activity[];
  pagination: Pagination;
};

type Category = "All" | "Projects" | "Tasks" | "Teams";

const activityConfig: Record<
  string,
  {
    label: string;
    icon: string;
    color: string;
    category: Category;
  }
> = {
  PROJECT_CREATED: {
    label: "Project Created",
    icon: "＋",
    color: "bg-violet-500/10 text-violet-400",
    category: "Projects",
  },
  PROJECT_UPDATED: {
    label: "Project Updated",
    icon: "✎",
    color: "bg-blue-500/10 text-blue-400",
    category: "Projects",
  },
  PROJECT_DELETED: {
    label: "Project Deleted",
    icon: "×",
    color: "bg-red-500/10 text-red-400",
    category: "Projects",
  },
  TASK_CREATED: {
    label: "Task Created",
    icon: "＋",
    color: "bg-violet-500/10 text-violet-400",
    category: "Tasks",
  },
  TASK_UPDATED: {
    label: "Task Updated",
    icon: "✎",
    color: "bg-blue-500/10 text-blue-400",
    category: "Tasks",
  },
  TASK_DELETED: {
    label: "Task Deleted",
    icon: "×",
    color: "bg-red-500/10 text-red-400",
    category: "Tasks",
  },
  TASK_ASSIGNED: {
    label: "Task Assignment Changed",
    icon: "◎",
    color: "bg-cyan-500/10 text-cyan-400",
    category: "Tasks",
  },
  TASK_STATUS_CHANGED: {
    label: "Task Status Changed",
    icon: "⇄",
    color: "bg-yellow-500/10 text-yellow-400",
    category: "Tasks",
  },
  TASK_COMPLETED: {
    label: "Task Completed",
    icon: "✓",
    color: "bg-green-500/10 text-green-400",
    category: "Tasks",
  },
  TEAM_CREATED: {
    label: "Team Created",
    icon: "＋",
    color: "bg-violet-500/10 text-violet-400",
    category: "Teams",
  },
  TEAM_UPDATED: {
    label: "Team Updated",
    icon: "✎",
    color: "bg-blue-500/10 text-blue-400",
    category: "Teams",
  },
  TEAM_DELETED: {
    label: "Team Deleted",
    icon: "×",
    color: "bg-red-500/10 text-red-400",
    category: "Teams",
  },
  MEMBER_ADDED: {
    label: "Member Added",
    icon: "＋",
    color: "bg-green-500/10 text-green-400",
    category: "Teams",
  },
  MEMBER_REMOVED: {
    label: "Member Removed",
    icon: "−",
    color: "bg-orange-500/10 text-orange-400",
    category: "Teams",
  },
  MEMBER_ROLE_CHANGED: {
    label: "Member Role Changed",
    icon: "⇄",
    color: "bg-yellow-500/10 text-yellow-400",
    category: "Teams",
  },
};

const PAGE_SIZE = 10;

const INITIAL_PAGINATION: Pagination = {
  page: 1,
  limit: PAGE_SIZE,
  total: 0,
  totalPages: 0,
};

function formatTime(date: string) {
  const timestamp = new Date(date).getTime();

  if (!Number.isFinite(timestamp)) {
    return "Unknown time";
  }

  const seconds = Math.max(
    0,
    Math.floor((Date.now() - timestamp) / 1000)
  );

  if (seconds < 60) return "Just now";

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  const days = Math.floor(hours / 24);

  if (days < 7) {
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }

  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatFullDate(date: string) {
  const parsedDate = new Date(date);

  if (!Number.isFinite(parsedDate.getTime())) {
    return "Unknown time";
  }

  return parsedDate.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ActivityPage() {
  const router = useRouter();

  const [activities, setActivities] = useState<Activity[]>([]);
  const [category, setCategory] = useState<Category>("All");
  const [selectedAction, setSelectedAction] = useState("All");
  const [page, setPage] = useState(1);

  const [pagination, setPagination] =
    useState<Pagination>(INITIAL_PAGINATION);

  const [stats, setStats] = useState<ActivityStats>({
    total: 0,
    projects: 0,
    tasks: 0,
    teams: 0,
    byAction: {},
  });

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);

  const [error, setError] = useState("");
  const [statsError, setStatsError] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);

  // AUTHENTICATED API REQUEST
  const apiRequest = useCallback(
    async <T,>(
      path: string,
      signal?: AbortSignal
    ): Promise<T> => {
      const token = localStorage.getItem("devflow_token");

      if (!token) {
        router.replace("/");
        throw new Error("Please log in.");
      }

      const response = await fetch(`${API_URL}${path}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal,
      });

      if (response.status === 401) {
        if (localStorage.getItem("devflow_token") === token) {
          localStorage.removeItem("devflow_token");
          router.replace("/");
        }

        throw new Error("Session expired. Please log in.");
      }

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.message || "Unable to fetch activities."
        );
      }

      if (data === null) {
        throw new Error("Invalid response from server.");
      }

      return data as T;
    },
    [router]
  );

  // LOAD STATISTICS USING ONE API REQUEST
  useEffect(() => {
    const controller = new AbortController();

    async function loadStats() {
      setStatsLoading(true);
      setStatsError("");

      try {
        const data = await apiRequest<ActivityStats>(
          "/api/activities/stats",
          controller.signal
        );

        if (controller.signal.aborted) return;

        setStats(data);

      } catch (err) {
        if (!controller.signal.aborted) {
          setStatsError(
            err instanceof Error
              ? err.message
              : "Unable to load activity statistics."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setStatsLoading(false);
        }
      }
    }

    loadStats();

    return () => controller.abort();

  }, [apiRequest, refreshKey]);

  // LOAD ACTIVITIES USING BACKEND FILTERING
  useEffect(() => {
    const controller = new AbortController();

    async function loadActivities() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_SIZE),
        });

        if (category !== "All") {
          params.set(
            "category",
            category.toLowerCase()
          );
        }

        if (selectedAction !== "All") {
          params.set("action", selectedAction);
        }

        const data = await apiRequest<ActivityResponse>(
          `/api/activities?${params.toString()}`,
          controller.signal
        );

        if (controller.signal.aborted) return;

        // Correct page if records have been removed
        const lastPage = Math.max(
          1,
          data.pagination.totalPages
        );

        if (page > lastPage) {
          setActivities([]);
          setPagination(data.pagination);
          setPage(lastPage);
          return;
        }

        setActivities(data.activities);
        setPagination(data.pagination);

      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load activities."
          );

          setActivities([]);
          setPagination(INITIAL_PAGINATION);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadActivities();

    return () => controller.abort();

  }, [
    apiRequest,
    category,
    selectedAction,
    page,
    refreshKey,
  ]);

  function changeCategory(value: Category) {
    setCategory(value);
    setSelectedAction("All");
    setPage(1);
  }

  function refreshActivities() {
    setRefreshKey((previous) => previous + 1);
  }

  function handleLogout() {
    localStorage.removeItem("devflow_token");
    router.replace("/");
  }

  const availableActions = Object.entries(
    activityConfig
  ).filter(
    ([, config]) =>
      category === "All" ||
      config.category === category
  );

  const statCards = [
    {
      label: "Total Activities",
      value: stats.total,
      color: "text-violet-400",
    },
    {
      label: "Project Activities",
      value: stats.projects,
      color: "text-blue-400",
    },
    {
      label: "Task Activities",
      value: stats.tasks,
      color: "text-green-400",
    },
    {
      label: "Team Activities",
      value: stats.teams,
      color: "text-orange-400",
    },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-white">

      {/* Navigation */}
      <header className="border-b border-zinc-800 bg-zinc-950">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">

          <button
            onClick={() => router.push("/dashboard")}
            className="text-2xl font-bold text-violet-400"
          >
            DevFlow
          </button>

          <nav className="flex flex-wrap items-center gap-5 text-sm">

            <button
              onClick={() => router.push("/dashboard")}
              className="text-zinc-400 hover:text-white"
            >
              Overview
            </button>

            <button
              onClick={() =>
                router.push("/dashboard/projects")
              }
              className="text-zinc-400 hover:text-white"
            >
              Projects
            </button>

            <button
              onClick={() =>
                router.push("/dashboard/tasks")
              }
              className="text-zinc-400 hover:text-white"
            >
              My Tasks
            </button>

            <button
              onClick={() =>
                router.push("/dashboard/team")
              }
              className="text-zinc-400 hover:text-white"
            >
              Team
            </button>

            <button
              className="font-medium text-violet-400"
              aria-current="page"
            >
              Activity
            </button>

            <button
              onClick={handleLogout}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-zinc-300 hover:bg-zinc-800"
            >
              Logout
            </button>

          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10">

        {/* Page heading */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-violet-400">
              Workspace History
            </p>

            <h1 className="text-3xl font-bold md:text-4xl">
              Activity Feed
            </h1>

            <p className="mt-2 text-zinc-400">
              Stay updated with everything happening
              across your workspace.
            </p>
          </div>

          <button
            onClick={refreshActivities}
            disabled={loading || statsLoading}
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-3 text-sm font-medium hover:border-violet-500 disabled:opacity-50"
          >
            {loading || statsLoading
              ? "Refreshing..."
              : "↻ Refresh Activity"}
          </button>
        </div>

        {/* Statistics */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {statCards.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5"
            >
              <p className="text-sm text-zinc-400">
                {stat.label}
              </p>

              {statsLoading ? (
                <div className="mt-3 h-9 w-16 animate-pulse rounded-lg bg-zinc-800" />
              ) : (
                <p
                  className={`mt-3 text-3xl font-bold ${stat.color}`}
                >
                  {statsError ? "—" : stat.value}
                </p>
              )}
            </div>
          ))}
        </div>

        {/* Statistics error */}
        {statsError && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-yellow-400">
            <p>{statsError}</p>

            <button
              onClick={refreshActivities}
              className="font-medium underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="mb-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">

          <div className="flex flex-wrap items-center justify-between gap-4">

            <div className="flex flex-wrap gap-2">
              {(
                ["All", "Projects", "Tasks", "Teams"] as Category[]
              ).map((item) => (
                <button
                  key={item}
                  onClick={() => changeCategory(item)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    category === item
                      ? "bg-violet-600 text-white"
                      : "bg-zinc-800 text-zinc-400 hover:text-white"
                  }`}
                >
                  {item === "All"
                    ? "All Activities"
                    : item}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by activity type"
              value={selectedAction}
              onChange={(event) => {
                setSelectedAction(event.target.value);
                setPage(1);
              }}
              className="max-w-full rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm text-zinc-300 outline-none focus:border-violet-500"
            >
              <option value="All">
                All Activity Types
              </option>

              {availableActions.map(([action, config]) => (
                <option key={action} value={action}>
                  {config.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
            <p>{error}</p>

            <button
              onClick={refreshActivities}
              className="font-medium underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* Activity timeline */}
        <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">

          <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-5">
            <h2 className="text-lg font-semibold">
              Recent Activity
            </h2>

            <span className="text-sm text-zinc-500">
              {loading
                ? "Loading..."
                : `${pagination.total} records`}
            </span>
          </div>

          {loading ? (
            <div className="space-y-4 p-6">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="flex animate-pulse gap-4"
                >
                  <div className="h-12 w-12 rounded-xl bg-zinc-800" />

                  <div className="flex-1 space-y-3">
                    <div className="h-4 w-1/3 rounded bg-zinc-800" />
                    <div className="h-3 w-2/3 rounded bg-zinc-800" />
                  </div>
                </div>
              ))}
            </div>

          ) : error ? (
            <div className="p-12 text-center text-zinc-500">
              Unable to display activities.
            </div>

          ) : activities.length === 0 ? (
            <div className="px-6 py-16 text-center">

              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/10 text-3xl text-violet-400">
                ◷
              </div>

              <h3 className="text-lg font-semibold">
                No activities found
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm text-zinc-500">
                Activities will appear here when you or
                your team create projects, update tasks
                or manage team members.
              </p>

              <button
                onClick={() => changeCategory("All")}
                className="mt-5 rounded-lg bg-violet-600 px-5 py-2 text-sm hover:bg-violet-500"
              >
                View All Activities
              </button>
            </div>

          ) : (
            <div className="divide-y divide-zinc-800">
              {activities.map((activity) => {

                const config =
                  activityConfig[activity.action] || {
                    label: activity.action.replaceAll(
                      "_",
                      " "
                    ),
                    icon: "•",
                    color: "bg-zinc-800 text-zinc-400",
                  };

                const projectName =
                  activity.project?.name ||
                  activity.metadata?.projectName;

                const taskTitle =
                  activity.task?.title ||
                  activity.metadata?.taskTitle;

                const teamName =
                  activity.team?.name ||
                  activity.metadata?.teamName;

                return (
                  <article
                    key={activity._id}
                    className="flex gap-4 px-5 py-6 transition hover:bg-zinc-800/40 sm:px-6"
                  >

                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl font-semibold ${config.color}`}
                    >
                      {config.icon}
                    </div>

                    <div className="min-w-0 flex-1">

                      <div className="flex flex-wrap items-center justify-between gap-2">

                        <h3 className="font-semibold text-zinc-100">
                          {config.label}
                        </h3>

                        <span
                          title={formatFullDate(
                            activity.createdAt
                          )}
                          className="text-xs text-zinc-500"
                        >
                          {formatTime(activity.createdAt)}
                        </span>
                      </div>

                      <p className="mt-2 break-words text-sm leading-relaxed text-zinc-300">
                        {activity.description}
                      </p>

                      {/* Activity details */}
                      <div className="mt-3 flex flex-wrap gap-2">

                        {projectName && (
                          <span className="break-all rounded-md bg-violet-500/10 px-2.5 py-1 text-xs text-violet-400">
                            Project: {projectName}
                          </span>
                        )}

                        {taskTitle && (
                          <span className="break-all rounded-md bg-blue-500/10 px-2.5 py-1 text-xs text-blue-400">
                            Task: {taskTitle}
                          </span>
                        )}

                        {teamName && (
                          <span className="break-all rounded-md bg-cyan-500/10 px-2.5 py-1 text-xs text-cyan-400">
                            Team: {teamName}
                          </span>
                        )}

                        {activity.metadata?.newStatus && (
                          <span className="rounded-md bg-green-500/10 px-2.5 py-1 text-xs text-green-400">
                            {activity.metadata.previousStatus
                              ? `${activity.metadata.previousStatus} → `
                              : ""}
                            {activity.metadata.newStatus}
                          </span>
                        )}

                        {activity.metadata?.newRole && (
                          <span className="rounded-md bg-yellow-500/10 px-2.5 py-1 text-xs text-yellow-400">
                            {activity.metadata.previousRole
                              ? `${activity.metadata.previousRole} → `
                              : ""}
                            {activity.metadata.newRole}
                          </span>
                        )}

                        {activity.metadata?.assigneeName && (
                          <span className="rounded-md bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300">
                            Assigned to:{" "}
                            {activity.metadata.assigneeName}
                          </span>
                        )}

                        {activity.metadata?.changedFields &&
                          activity.metadata.changedFields.length > 0 && (
                            <span className="rounded-md bg-zinc-800 px-2.5 py-1 text-xs text-zinc-400">
                              Updated:{" "}
                              {activity.metadata.changedFields.join(", ")}
                            </span>
                          )}

                        {typeof activity.metadata
                          ?.unassignedTasks === "number" && (
                          <span className="rounded-md bg-orange-500/10 px-2.5 py-1 text-xs text-orange-400">
                            {activity.metadata.unassignedTasks}{" "}
                            tasks unassigned
                          </span>
                        )}

                        {typeof activity.metadata
                          ?.deletedTasks === "number" && (
                          <span className="rounded-md bg-red-500/10 px-2.5 py-1 text-xs text-red-400">
                            {activity.metadata.deletedTasks}{" "}
                            tasks deleted
                          </span>
                        )}

                        {typeof activity.metadata
                          ?.deletedProjects === "number" && (
                          <span className="rounded-md bg-red-500/10 px-2.5 py-1 text-xs text-red-400">
                            {activity.metadata.deletedProjects}{" "}
                            projects deleted
                          </span>
                        )}

                      </div>

                      {/* Activity author */}
                      <div className="mt-4 flex flex-wrap items-center gap-2">

                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-xs font-semibold text-violet-300">
                          {(
                            activity.user?.name || "U"
                          )
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <span className="text-xs text-zinc-500">
                          By{" "}
                          <span className="text-zinc-300">
                            {activity.user?.name ||
                              "Unknown user"}
                          </span>
                        </span>

                        <span className="text-xs text-zinc-600">
                          ·
                        </span>

                        <span className="text-xs text-zinc-500">
                          {formatFullDate(
                            activity.createdAt
                          )}
                        </span>
                      </div>

                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {!loading &&
            !error &&
            pagination.total > 0 &&
            activities.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 px-6 py-5">

                <p className="text-sm text-zinc-500">
                  Showing{" "}
                  {(pagination.page - 1) * PAGE_SIZE + 1}
                  {" – "}
                  {Math.min(
                    pagination.page * PAGE_SIZE,
                    pagination.total
                  )}{" "}
                  of {pagination.total}
                </p>

                <div className="flex items-center gap-3">

                  <button
                    disabled={page <= 1}
                    onClick={() =>
                      setPage((previous) =>
                        Math.max(1, previous - 1)
                      )
                    }
                    className="rounded-lg border border-zinc-700 px-4 py-2 text-sm hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    ← Previous
                  </button>

                  <span className="text-sm text-zinc-400">
                    {pagination.page} / {pagination.totalPages}
                  </span>

                  <button
                    disabled={
                      page >= pagination.totalPages ||
                      page >= 10000
                    }
                    onClick={() =>
                      setPage((previous) => previous + 1)
                    }
                    className="rounded-lg border border-zinc-700 px-4 py-2 text-sm hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    Next →
                  </button>

                </div>
              </div>
            )}

        </section>

        <footer className="mt-10 border-t border-zinc-800 py-6 text-center text-sm text-zinc-600">
          DevFlow — Build better, together.
        </footer>

      </main>
    </div>
  );
}