
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

interface Project {
  _id: string;
  name: string;
  description: string;
  status: string;
  priority: string;
  deadline: string | null;
}

interface Task {
  _id: string;
  title: string;
  project: string;
  status: string;
  priority: string;
  deadline: string | null;
}

interface TeamUser {
  _id: string;
  name: string;
  email: string;
}

interface TeamMember {
  user: TeamUser | null;
  role: "Owner" | "Admin" | "Member";
}

interface Team {
  _id: string;
  name: string;
  description: string;
  members: TeamMember[];
}

interface Activity {
  _id: string;
  user: {
    _id: string;
    name: string;
  } | null;
  action: string;
  description: string;
  createdAt: string;
}

const activityConfig: Record<
  string,
  {
    label: string;
    icon: string;
    color: string;
  }
> = {
  PROJECT_CREATED: {
    label: "Project Created",
    icon: "＋",
    color: "bg-violet-500/10 text-violet-400",
  },
  PROJECT_UPDATED: {
    label: "Project Updated",
    icon: "✎",
    color: "bg-blue-500/10 text-blue-400",
  },
  PROJECT_DELETED: {
    label: "Project Deleted",
    icon: "×",
    color: "bg-red-500/10 text-red-400",
  },
  TASK_CREATED: {
    label: "Task Created",
    icon: "＋",
    color: "bg-violet-500/10 text-violet-400",
  },
  TASK_UPDATED: {
    label: "Task Updated",
    icon: "✎",
    color: "bg-blue-500/10 text-blue-400",
  },
  TASK_DELETED: {
    label: "Task Deleted",
    icon: "×",
    color: "bg-red-500/10 text-red-400",
  },
  TASK_ASSIGNED: {
    label: "Task Assignment Changed",
    icon: "◎",
    color: "bg-cyan-500/10 text-cyan-400",
  },
  TASK_STATUS_CHANGED: {
    label: "Task Status Changed",
    icon: "⇄",
    color: "bg-yellow-500/10 text-yellow-400",
  },
  TASK_COMPLETED: {
    label: "Task Completed",
    icon: "✓",
    color: "bg-green-500/10 text-green-400",
  },
  TEAM_CREATED: {
    label: "Team Created",
    icon: "＋",
    color: "bg-violet-500/10 text-violet-400",
  },
  TEAM_UPDATED: {
    label: "Team Updated",
    icon: "✎",
    color: "bg-blue-500/10 text-blue-400",
  },
  TEAM_DELETED: {
    label: "Team Deleted",
    icon: "×",
    color: "bg-red-500/10 text-red-400",
  },
  MEMBER_ADDED: {
    label: "Member Added",
    icon: "＋",
    color: "bg-green-500/10 text-green-400",
  },
  MEMBER_REMOVED: {
    label: "Member Removed",
    icon: "−",
    color: "bg-orange-500/10 text-orange-400",
  },
  MEMBER_ROLE_CHANGED: {
    label: "Member Role Changed",
    icon: "⇄",
    color: "bg-yellow-500/10 text-yellow-400",
  },
};

function formatActivityTime(date: string) {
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

export default function Dashboard() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [userId, setUserId] = useState("");

  const [activities, setActivities] = useState<Activity[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");
  const [activityRefresh, setActivityRefresh] = useState(0);

  // Fetch dashboard data
  useEffect(() => {
    const token = localStorage.getItem("devflow_token");

    if (!token) {
      router.replace("/");
      return;
    }

    const controller = new AbortController();

    const fetchDashboardData = async () => {
      try {
        const headers = {
          Authorization: `Bearer ${token}`,
        };

        const [
          profileResponse,
          projectsResponse,
          tasksResponse,
          teamsResponse,
        ] = await Promise.all([
          fetch(`${API_URL}/api/profile`, {
            headers,
            signal: controller.signal,
          }),

          fetch(`${API_URL}/api/projects`, {
            headers,
            signal: controller.signal,
          }),

          fetch(`${API_URL}/api/tasks`, {
            headers,
            signal: controller.signal,
          }),

          fetch(`${API_URL}/api/teams`, {
            headers,
            signal: controller.signal,
          }),
        ]);

        const responses = [
          profileResponse,
          projectsResponse,
          tasksResponse,
          teamsResponse,
        ];

        if (controller.signal.aborted) return;

        if (
          responses.some(
            (response) => response.status === 401
          )
        ) {
          localStorage.removeItem("devflow_token");
          router.replace("/");
          return;
        }

        if (responses.some((response) => !response.ok)) {
          throw new Error("Unable to load dashboard data.");
        }

        const [
          profileData,
          projectsData,
          tasksData,
          teamsData,
        ] = await Promise.all([
          profileResponse.json(),
          projectsResponse.json(),
          tasksResponse.json(),
          teamsResponse.json(),
        ]);

        if (!controller.signal.aborted) {
          setUserId(
            profileData.user?._id ||
            profileData.user?.id ||
            profileData.user?.userId ||
            ""
          );

          setProjects(projectsData);
          setTasks(tasksData);
          setTeams(teamsData);
          setLoading(false);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to connect to the server."
          );

          setLoading(false);
        }
      }
    };

    fetchDashboardData();

    return () => controller.abort();
  }, [router]);

  // Fetch five latest activities independently
  useEffect(() => {
    const token = localStorage.getItem("devflow_token");

    if (!token) {
      router.replace("/");
      return;
    }

    const controller = new AbortController();

    async function fetchRecentActivities() {
      setActivityLoading(true);
      setActivityError("");

      try {
        const response = await fetch(
          `${API_URL}/api/activities?page=1&limit=5`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) return;

        if (response.status === 401) {
          localStorage.removeItem("devflow_token");
          router.replace("/");
          return;
        }

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Unable to load recent activities."
          );
        }

        if (!controller.signal.aborted) {
          setActivities(
            Array.isArray(data.activities)
              ? data.activities
              : []
          );
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setActivityError(
            err instanceof Error
              ? err.message
              : "Unable to load recent activities."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setActivityLoading(false);
        }
      }
    }

    fetchRecentActivities();

    return () => controller.abort();
  }, [router, activityRefresh]);

  // Logout
  const handleLogout = () => {
    localStorage.removeItem("devflow_token");
    router.replace("/");
  };

  // Project statistics
  const totalProjects = projects.length;

  const activeProjects = projects.filter(
    (project) => project.status === "In Progress"
  ).length;

  // Task statistics
  const totalTasks = tasks.length;

  const todoTasks = tasks.filter(
    (task) => task.status === "To Do"
  ).length;

  const inProgressTasks = tasks.filter(
    (task) => task.status === "In Progress"
  ).length;

  const completedTasks = tasks.filter(
    (task) => task.status === "Done"
  ).length;

  const activeTasks = todoTasks + inProgressTasks;

  const completionRate =
    totalTasks === 0
      ? 0
      : Math.round((completedTasks / totalTasks) * 100);

  // Team statistics
  const totalTeams = teams.length;

  const totalMembers = new Set(
    teams.flatMap((team) =>
      team.members.flatMap((member) =>
        member.user ? [member.user._id] : []
      )
    )
  ).size;

  const ownedTeams = teams.filter((team) =>
    team.members.some(
      (member) =>
        member.user?._id === userId &&
        member.role === "Owner"
    )
  ).length;

  const recentProjects = projects.slice(0, 3);
  const recentTeams = teams.slice(0, 3);

  const statistics = [
    {
      label: "Total Projects",
      value: totalProjects,
      color: "text-violet-400",
      description: `${activeProjects} in progress`,
    },
    {
      label: "Total Tasks",
      value: totalTasks,
      color: "text-white",
      description: "Across all projects",
    },
    {
      label: "Active Tasks",
      value: activeTasks,
      color: "text-blue-400",
      description: `${inProgressTasks} in progress`,
    },
    {
      label: "Completed Tasks",
      value: completedTasks,
      color: "text-green-400",
      description: `${completionRate}% completion rate`,
    },
    {
      label: "Total Teams",
      value: totalTeams,
      color: "text-violet-400",
      description: `${ownedTeams} owned by you`,
    },
    {
      label: "Team Members",
      value: totalMembers,
      color: "text-cyan-400",
      description: "Unique members, including you",
    },
  ];

  // Loading screen
  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-zinc-800 border-t-violet-500" />

          <p>Loading your workspace...</p>
        </div>
      </div>
    );
  }

  // Error screen
  if (error) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-red-400 mb-5">
            {error}
          </p>

          <button
            onClick={() => window.location.reload()}
            className="bg-violet-600 text-white px-5 py-3 rounded-lg"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-white flex flex-col md:flex-row">

      {/* Sidebar */}
      <aside className="w-full md:w-64 md:shrink-0 bg-[#111113] border-r border-zinc-800 p-6 flex flex-col md:min-h-screen">

        <h1 className="text-3xl font-bold mb-8 md:mb-12">
          Dev<span className="text-violet-500">Flow</span>
        </h1>

        <nav className="space-y-3 flex-1">

          <div className="bg-violet-600 rounded-lg p-3">
            Overview
          </div>

          {[
            {
              label: "Projects",
              path: "/dashboard/projects",
            },
            {
              label: "My Tasks",
              path: "/dashboard/tasks",
            },
            {
              label: "Team",
              path: "/dashboard/team",
            },
            {
              label: "Activity",
              path: "/dashboard/activity",
            },
          ].map((item) => (
            <button
              key={item.label}
              onClick={() => router.push(item.path)}
              className="block w-full text-left p-3 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              {item.label}
            </button>
          ))}

          <button
  onClick={() => router.push("/dashboard/settings")}
  className="block w-full text-left p-3 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
>
  Settings
</button>

        </nav>

        <button
          onClick={handleLogout}
          className="mt-6 bg-red-950 text-red-400 rounded-lg p-3 hover:bg-red-900"
        >
          Logout
        </button>

      </aside>

      {/* Main dashboard */}
      <main className="flex-1 min-w-0 p-6 md:p-8">

        {/* Welcome section */}
        <div className="flex flex-wrap items-center justify-between gap-4">

          <div>
            <h2 className="text-3xl font-bold">
              Welcome to DevFlow
            </h2>

            <p className="text-zinc-400 mt-2">
              Manage your projects, tasks and team in one workspace.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">

            <button
              onClick={() => router.push("/dashboard/team")}
              className="bg-zinc-800 hover:bg-zinc-700 px-5 py-3 rounded-lg font-medium"
            >
              Manage Teams
            </button>

            <button
              onClick={() => router.push("/dashboard/projects")}
              className="bg-violet-600 hover:bg-violet-700 px-5 py-3 rounded-lg font-medium"
            >
              Manage Projects
            </button>

          </div>

        </div>

        {/* Statistics cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-5 mt-8">

          {statistics.map((item) => (
            <div
              key={item.label}
              className="bg-[#111113] border border-zinc-800 rounded-xl p-6"
            >
              <p className="text-zinc-400 text-sm">
                {item.label}
              </p>

              <h3 className={`text-4xl font-bold mt-3 ${item.color}`}>
                {item.value}
              </h3>

              <p className="text-zinc-500 text-xs mt-3">
                {item.description}
              </p>
            </div>
          ))}

        </div>

        {/* Task progress section */}
        <div className="mt-8 grid grid-cols-1 xl:grid-cols-2 gap-6">

          {/* Overall progress */}
          <div className="bg-[#111113] border border-zinc-800 rounded-xl p-6">

            <h3 className="text-xl font-semibold">
              Overall Progress
            </h3>

            <p className="text-zinc-400 text-sm mt-2">
              Task completion across all your projects.
            </p>

            <div className="flex items-center justify-between mt-8">

              <span className="text-zinc-400 text-sm">
                Completion Rate
              </span>

              <span className="text-3xl font-bold text-violet-400">
                {completionRate}%
              </span>

            </div>

            <div className="w-full h-3 bg-zinc-800 rounded-full overflow-hidden mt-4">

              <div
                className="h-full bg-violet-500 rounded-full transition-all duration-500"
                style={{ width: `${completionRate}%` }}
              />

            </div>

            <p className="text-zinc-500 text-sm mt-3">
              {completedTasks} of {totalTasks} tasks completed
            </p>

            <button
              onClick={() => router.push("/dashboard/tasks")}
              className="mt-6 text-violet-400 hover:text-violet-300 text-sm"
            >
              View Task Board →
            </button>

          </div>

          {/* Task distribution */}
          <div className="bg-[#111113] border border-zinc-800 rounded-xl p-6">

            <h3 className="text-xl font-semibold">
              Task Overview
            </h3>

            <p className="text-zinc-400 text-sm mt-2">
              Current distribution of your tasks.
            </p>

            <div className="space-y-5 mt-6">

              {[
                {
                  label: "To Do",
                  count: todoTasks,
                  color: "bg-zinc-400",
                },
                {
                  label: "In Progress",
                  count: inProgressTasks,
                  color: "bg-blue-500",
                },
                {
                  label: "Completed",
                  count: completedTasks,
                  color: "bg-green-500",
                },
              ].map((item) => (
                <div key={item.label}>

                  <div className="flex items-center justify-between mb-2">

                    <div className="flex items-center gap-2">

                      <span className={`w-3 h-3 rounded-full ${item.color}`} />

                      <span className="text-sm text-zinc-300">
                        {item.label}
                      </span>

                    </div>

                    <span className="font-semibold">
                      {item.count}
                    </span>

                  </div>

                  <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">

                    <div
                      className={`h-full rounded-full transition-all duration-500 ${item.color}`}
                      style={{
                        width: `${
                          totalTasks === 0
                            ? 0
                            : (item.count / totalTasks) * 100
                        }%`,
                      }}
                    />

                  </div>

                </div>
              ))}

            </div>

          </div>

        </div>

        {/* Recent projects */}
        <div className="mt-8 bg-[#111113] border border-zinc-800 rounded-xl p-6">

          <div className="flex items-center justify-between gap-4 mb-6">

            <h3 className="text-xl font-semibold">
              Recent Projects
            </h3>

            <button
              onClick={() => router.push("/dashboard/projects")}
              className="text-violet-400 hover:text-violet-300 text-sm"
            >
              View All →
            </button>

          </div>

          {recentProjects.length === 0 ? (

            <div className="text-center py-16">

              <h4 className="text-lg font-medium">
                No projects yet
              </h4>

              <p className="text-zinc-500 mt-2">
                Create your first project to get started.
              </p>

              <button
                onClick={() => router.push("/dashboard/projects")}
                className="mt-5 bg-violet-600 hover:bg-violet-700 px-5 py-3 rounded-lg"
              >
                Create Project
              </button>

            </div>

          ) : (

            <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">

              {recentProjects.map((project) => {

                const projectTasks = tasks.filter(
                  (task) => task.project === project._id
                );

                const finishedTasks = projectTasks.filter(
                  (task) => task.status === "Done"
                ).length;

                const projectProgress =
                  projectTasks.length === 0
                    ? 0
                    : Math.round(
                        (finishedTasks / projectTasks.length) * 100
                      );

                return (
                  <div
                    key={project._id}
                    className="bg-zinc-900 border border-zinc-800 rounded-xl p-5"
                  >

                    <h4 className="text-lg font-semibold break-words">
                      {project.name}
                    </h4>

                    <p className="text-zinc-400 text-sm mt-2 min-h-10 break-words">
                      {project.description || "No description"}
                    </p>

                    <div className="flex flex-wrap gap-2 mt-4">

                      <span
                        className={`text-xs px-3 py-1 rounded-full ${
                          project.status === "Completed"
                            ? "bg-green-500/10 text-green-400"
                            : project.status === "In Progress"
                            ? "bg-blue-500/10 text-blue-400"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        {project.status}
                      </span>

                      <span
                        className={`text-xs px-3 py-1 rounded-full ${
                          project.priority === "High"
                            ? "bg-red-500/10 text-red-400"
                            : project.priority === "Medium"
                            ? "bg-yellow-500/10 text-yellow-400"
                            : "bg-green-500/10 text-green-400"
                        }`}
                      >
                        {project.priority} Priority
                      </span>

                    </div>

                    <div className="flex justify-between text-xs mt-6">

                      <span className="text-zinc-400">
                        Project Progress
                      </span>

                      <span className="text-violet-400">
                        {projectProgress}%
                      </span>

                    </div>

                    <div className="h-2 bg-zinc-800 rounded-full overflow-hidden mt-2">

                      <div
                        className="h-full bg-violet-500 rounded-full"
                        style={{ width: `${projectProgress}%` }}
                      />

                    </div>

                    <p className="text-zinc-500 text-xs mt-3">
                      {finishedTasks} of {projectTasks.length} tasks completed
                    </p>

                    <p className="text-zinc-500 text-xs mt-4">
                      Deadline:{" "}
                      {project.deadline
                        ? new Date(
                            project.deadline
                          ).toLocaleDateString("en-IN", {
                            timeZone: "UTC",
                          })
                        : "Not set"}
                    </p>

                  </div>
                );
              })}

            </div>

          )}

        </div>

        {/* Recent teams */}
        <div className="mt-8 bg-[#111113] border border-zinc-800 rounded-xl p-6">

          <div className="flex items-center justify-between gap-4 mb-6">

            <h3 className="text-xl font-semibold">
              Recent Teams
            </h3>

            <button
              onClick={() => router.push("/dashboard/team")}
              className="text-violet-400 hover:text-violet-300 text-sm"
            >
              View All →
            </button>

          </div>

          {recentTeams.length === 0 ? (

            <div className="text-center py-12">

              <div className="text-4xl mb-4">
                👥
              </div>

              <h4 className="text-lg font-medium">
                No teams yet
              </h4>

              <p className="text-zinc-500 mt-2">
                Create a team to start collaborating.
              </p>

              <button
                onClick={() => router.push("/dashboard/team")}
                className="mt-5 bg-violet-600 hover:bg-violet-700 px-5 py-3 rounded-lg"
              >
                Create Team
              </button>

            </div>

          ) : (

            <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">

              {recentTeams.map((team) => {

                const myRole = team.members.find(
                  (member) =>
                    member.user?._id === userId
                )?.role;

                return (
                  <div
                    key={team._id}
                    className="bg-zinc-900 border border-zinc-800 rounded-xl p-5"
                  >

                    <div className="flex justify-between items-start gap-3">

                      <div className="flex items-center gap-3 min-w-0">

                        <div className="w-11 h-11 shrink-0 rounded-lg bg-violet-500/10 text-violet-400 flex items-center justify-center text-xl">
                          👥
                        </div>

                        <div className="min-w-0">

                          <h4 className="font-semibold break-words">
                            {team.name}
                          </h4>

                          <p className="text-zinc-500 text-xs mt-1">
                            {team.members.length} member
                            {team.members.length !== 1 ? "s" : ""}
                          </p>

                        </div>

                      </div>

                      {myRole && (
                        <span
                          className={`text-xs px-3 py-1 rounded-full ${
                            myRole === "Owner"
                              ? "bg-violet-500/10 text-violet-400"
                              : myRole === "Admin"
                              ? "bg-blue-500/10 text-blue-400"
                              : "bg-zinc-800 text-zinc-300"
                          }`}
                        >
                          {myRole}
                        </span>
                      )}

                    </div>

                    <p className="text-zinc-400 text-sm mt-4 min-h-10 break-words">
                      {team.description || "No description"}
                    </p>

                    {/* Member avatars */}
                    <div className="flex items-center mt-5">

                      <div className="flex -space-x-2">

                        {team.members
                          .filter((member) => member.user)
                          .slice(0, 5)
                          .map((member) => (
                            <div
                              key={member.user!._id}
                              title={
                                member.user!.name ||
                                member.user!.email
                              }
                              className="w-9 h-9 rounded-full border-2 border-zinc-900 bg-violet-900 text-violet-200 flex items-center justify-center text-xs font-bold"
                            >
                              {(
                                member.user!.name ||
                                member.user!.email
                              )
                                .charAt(0)
                                .toUpperCase()}
                            </div>
                          ))}

                      </div>

                      {team.members.filter((member) => member.user).length > 5 && (
                        <span className="text-zinc-500 text-xs ml-3">
                          +{team.members.filter((member) => member.user).length - 5} more
                        </span>
                      )}

                    </div>

                    <button
                      onClick={() => router.push("/dashboard/team")}
                      className="mt-6 text-violet-400 hover:text-violet-300 text-sm"
                    >
                      View Teams →
                    </button>

                  </div>
                );
              })}

            </div>

          )}

        </div>

        {/* Recent activity */}
        <div className="mt-8 bg-[#111113] border border-zinc-800 rounded-xl p-6">

          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">

            <div>
              <h3 className="text-xl font-semibold">
                Recent Activity
              </h3>

              <p className="text-zinc-500 text-sm mt-2">
                Latest updates across your workspace.
              </p>
            </div>

            <div className="flex items-center gap-4">

              <button
                onClick={() =>
                  setActivityRefresh((previous) => previous + 1)
                }
                disabled={activityLoading}
                className="text-zinc-400 hover:text-white text-sm disabled:opacity-50"
              >
                ↻ Refresh
              </button>

              <button
                onClick={() => router.push("/dashboard/activity")}
                className="text-violet-400 hover:text-violet-300 text-sm"
              >
                View All Activities →
              </button>

            </div>

          </div>

          {activityLoading ? (

            <div className="space-y-5 py-4">

              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="flex animate-pulse items-center gap-4"
                >
                  <div className="w-11 h-11 rounded-xl bg-zinc-800" />

                  <div className="flex-1 space-y-3">
                    <div className="h-3 w-1/3 bg-zinc-800 rounded" />
                    <div className="h-3 w-2/3 bg-zinc-800 rounded" />
                  </div>
                </div>
              ))}

            </div>

          ) : activityError ? (

            <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-5">

              <p className="text-red-400 text-sm">
                {activityError}
              </p>

              <button
                onClick={() =>
                  setActivityRefresh((previous) => previous + 1)
                }
                className="mt-3 text-violet-400 text-sm"
              >
                Try Again
              </button>

            </div>

          ) : activities.length === 0 ? (

            <div className="text-center py-12">

              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-violet-500/10 text-violet-400 text-3xl">
                ◷
              </div>

              <h4 className="text-lg font-medium">
                No recent activities
              </h4>

              <p className="text-zinc-500 text-sm mt-2">
                Your project, task and team updates will appear here.
              </p>

              <button
                onClick={() => router.push("/dashboard/activity")}
                className="mt-5 text-violet-400 text-sm"
              >
                Open Activity Feed →
              </button>

            </div>

          ) : (

            <div className="divide-y divide-zinc-800">

              {activities.map((activity) => {

                const config =
                  activityConfig[activity.action] || {
                    label: activity.action.replaceAll("_", " "),
                    icon: "•",
                    color: "bg-zinc-800 text-zinc-400",
                  };

                return (
                  <div
                    key={activity._id}
                    className="flex items-start gap-4 py-5"
                  >

                    <div
                      className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center text-xl font-semibold ${config.color}`}
                    >
                      {config.icon}
                    </div>

                    <div className="flex-1 min-w-0">

                      <div className="flex flex-wrap items-center justify-between gap-2">

                        <h4 className="font-medium text-zinc-100">
                          {config.label}
                        </h4>

                        <span
                          title={new Date(
                            activity.createdAt
                          ).toLocaleString("en-IN")}
                          className="text-zinc-500 text-xs"
                        >
                          {formatActivityTime(activity.createdAt)}
                        </span>

                      </div>

                      <p className="text-zinc-400 text-sm mt-2 break-words">
                        {activity.description}
                      </p>

                      <div className="flex items-center gap-2 mt-3">

                        <div className="w-6 h-6 rounded-full bg-violet-500/20 text-violet-300 flex items-center justify-center text-xs font-semibold">
                          {(activity.user?.name || "U")
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <span className="text-zinc-500 text-xs">
                          By{" "}
                          <span className="text-zinc-300">
                            {activity.user?.name || "Unknown user"}
                          </span>
                        </span>

                      </div>

                    </div>

                  </div>
                );
              })}

            </div>

          )}

        </div>

        {/* Footer */}
        <footer className="text-center text-zinc-600 text-xs mt-10">
          DevFlow · Developer Project Management Workspace
        </footer>

      </main>

    </div>
  );
}
