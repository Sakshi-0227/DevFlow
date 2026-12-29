
"use client";

import { useEffect, useState, useCallback } from "react";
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
  team: string | null;
  teamName: string | null;
  myRole: "Owner" | "Admin" | "Member";
  canManage: boolean;
  isShared: boolean;
}

interface TeamMember {
  user: {
    _id: string;
    name: string;
    email: string;
  } | null;
  role: "Owner" | "Admin" | "Member";
}

interface Team {
  _id: string;
  name: string;
  description: string;
  members: TeamMember[];
}

type ProjectFilter = "All" | "Personal" | "Shared";

const emptyForm = {
  name: "",
  description: "",
  status: "Planning",
  priority: "Medium",
  deadline: "",
  projectType: "Personal",
  team: "",
};

export default function Projects() {
  const router = useRouter();

  const [projects, setProjects] = useState<Project[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [userId, setUserId] = useState("");

  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [filter, setFilter] = useState<ProjectFilter>("All");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // API request helper
  const apiRequest = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const token = localStorage.getItem("devflow_token");

      if (!token) {
        router.replace("/");
        throw new Error("Please log in.");
      }

      const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        localStorage.removeItem("devflow_token");
        router.replace("/");
        throw new Error("Session expired.");
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
      }

      return data;
    },
    [router]
  );

  // Load projects, teams and profile
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [projectData, teamData, profileData] =
        await Promise.all([
          apiRequest("/api/projects"),
          apiRequest("/api/teams"),
          apiRequest("/api/profile"),
        ]);

      setProjects(projectData);
      setTeams(teamData);

      setUserId(
        profileData.user?._id ||
        profileData.user?.id ||
        profileData.user?.userId ||
        ""
      );

    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Refresh project list
  const fetchProjects = async () => {
    const data = await apiRequest("/api/projects");
    setProjects(data);
  };

  // Teams where current user is Owner or Admin
  const manageableTeams = teams.filter((team) =>
    team.members.some(
      (member) =>
        member.user?._id === userId &&
        ["Owner", "Admin"].includes(member.role)
    )
  );

  // Project statistics
  const personalProjects = projects.filter(
    (project) => !project.isShared
  );

  const sharedProjects = projects.filter(
    (project) => project.isShared
  );

  const completedProjects = projects.filter(
    (project) => project.status === "Completed"
  );

  // Project filtering
  const filteredProjects = projects.filter((project) => {
    if (filter === "Personal") {
      return !project.isShared;
    }

    if (filter === "Shared") {
      return project.isShared;
    }

    return true;
  });

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
  };

  const openCreateForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  // Create or update project
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      setError("Project name is required.");
      return;
    }

    if (
      !editingId &&
      form.projectType === "Shared" &&
      !form.team
    ) {
      setError("Please select a team.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description,
        status: form.status,
        priority: form.priority,
        deadline: form.deadline || null,

        ...(!editingId
          ? {
              team:
                form.projectType === "Shared"
                  ? form.team
                  : null,
            }
          : {}),
      };

      await apiRequest(
        editingId
          ? `/api/projects/${editingId}`
          : "/api/projects",
        {
          method: editingId ? "PUT" : "POST",
          body: JSON.stringify(payload),
        }
      );

      setSuccess(
        editingId
          ? "Project updated successfully."
          : "Project created successfully."
      );

      resetForm();

      await fetchProjects();

    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // Edit project
  const handleEdit = (project: Project) => {
    if (!project.canManage) return;

    setError("");
    setSuccess("");

    setEditingId(project._id);

    setForm({
      name: project.name,
      description: project.description,
      status: project.status,
      priority: project.priority,
      deadline: project.deadline
        ? project.deadline.split("T")[0]
        : "",
      projectType: project.isShared
        ? "Shared"
        : "Personal",
      team: project.team || "",
    });

    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // Delete project
  const handleDelete = async (project: Project) => {
    if (!project.canManage) return;

    const confirmed = window.confirm(
      `Delete "${project.name}"?\n\nThis will permanently delete the project and all its associated tasks.`
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");
      setDeletingId(project._id);

      await apiRequest(`/api/projects/${project._id}`, {
        method: "DELETE",
      });

      if (editingId === project._id) {
        resetForm();
      }

      setSuccess("Project deleted successfully.");

      await fetchProjects();

    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDeletingId(null);
    }
  };

  const logout = () => {
    localStorage.removeItem("devflow_token");
    router.replace("/");
  };

  const inputStyle =
    "w-full bg-zinc-900 border border-zinc-700 rounded-lg p-3 text-white outline-none focus:border-violet-500 disabled:opacity-50";

  const stats = [
    {
      label: "Total Projects",
      value: projects.length,
      icon: "📁",
      color: "text-violet-400",
    },
    {
      label: "Personal Projects",
      value: personalProjects.length,
      icon: "🔒",
      color: "text-blue-400",
    },
    {
      label: "Shared Projects",
      value: sharedProjects.length,
      icon: "👥",
      color: "text-yellow-400",
    },
    {
      label: "Completed Projects",
      value: completedProjects.length,
      icon: "✓",
      color: "text-green-400",
    },
  ];

  return (
    <div className="min-h-screen bg-[#09090b] text-white">

      {/* Navigation */}
      <header className="border-b border-zinc-800 bg-[#111113]">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">

          <div className="text-xl font-bold text-violet-400">
            DevFlow
          </div>

          <nav className="flex flex-wrap items-center gap-5 text-sm">

            <button
              onClick={() => router.push("/dashboard")}
              className="text-zinc-400 hover:text-white"
            >
              Overview
            </button>

            <button className="text-violet-400 font-semibold">
              Projects
            </button>

            <button
              onClick={() => router.push("/dashboard/tasks")}
              className="text-zinc-400 hover:text-white"
            >
              My Tasks
            </button>

            <button
              onClick={() => router.push("/dashboard/team")}
              className="text-zinc-400 hover:text-white"
            >
              Team
            </button>

            <button
              onClick={logout}
              className="text-red-400 hover:text-red-300"
            >
              Logout
            </button>

          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 md:p-8">

        {/* Page heading */}
        <div className="flex flex-wrap justify-between items-center gap-4 mb-8">

          <div>
            <h1 className="text-3xl font-bold">
              Projects
            </h1>

            <p className="text-zinc-400 mt-2">
              Manage personal projects and collaborate with your teams.
            </p>
          </div>

          <button
            onClick={openCreateForm}
            disabled={loading || saving}
            className="bg-violet-600 hover:bg-violet-700 px-5 py-3 rounded-lg font-medium disabled:opacity-50"
          >
            + Create Project
          </button>

        </div>

        {/* Error message */}
        {error && (
          <div
            role="alert"
            className="bg-red-950/60 border border-red-900 text-red-400 p-4 rounded-lg mb-6 flex justify-between gap-4"
          >
            <span>{error}</span>

            <button onClick={() => setError("")}>
              ✕
            </button>
          </div>
        )}

        {/* Success message */}
        {success && (
          <div
            role="status"
            className="bg-green-950/60 border border-green-900 text-green-400 p-4 rounded-lg mb-6 flex justify-between gap-4"
          >
            <span>{success}</span>

            <button onClick={() => setSuccess("")}>
              ✕
            </button>
          </div>
        )}

        {/* Statistics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">

          {stats.map((stat) => (
            <div
              key={stat.label}
              className="bg-[#111113] border border-zinc-800 rounded-xl p-5"
            >

              <div className="flex justify-between items-center gap-2">
                <p className="text-sm text-zinc-400">
                  {stat.label}
                </p>

                <span className={stat.color}>
                  {stat.icon}
                </span>
              </div>

              <h2 className={`text-3xl font-bold mt-3 ${stat.color}`}>
                {loading ? "—" : stat.value}
              </h2>

            </div>
          ))}

        </div>

        {/* Create / Edit form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="bg-[#111113] border border-zinc-800 rounded-xl p-6 mb-8 space-y-5"
          >

            <div>
              <h2 className="text-xl font-semibold">
                {editingId
                  ? "Edit Project"
                  : "Create New Project"}
              </h2>

              <p className="text-zinc-500 text-sm mt-1">
                {editingId
                  ? "Update your project information."
                  : "Start a personal project or collaborate with your team."}
              </p>
            </div>

            <div>
              <label className="block mb-2">
                Project Name
              </label>

              <input
                className={inputStyle}
                placeholder="Enter project name"
                value={form.name}
                onChange={(e) =>
                  setForm({
                    ...form,
                    name: e.target.value,
                  })
                }
                required
              />
            </div>

            <div>
              <label className="block mb-2">
                Description
              </label>

              <textarea
                className={inputStyle}
                placeholder="Project description"
                value={form.description}
                onChange={(e) =>
                  setForm({
                    ...form,
                    description: e.target.value,
                  })
                }
                rows={4}
              />
            </div>

            {/* Project type */}
            <div>
              <label className="block mb-2">
                Project Type
              </label>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                <button
                  type="button"
                  disabled={Boolean(editingId)}
                  onClick={() =>
                    setForm({
                      ...form,
                      projectType: "Personal",
                      team: "",
                    })
                  }
                  className={`text-left border rounded-xl p-4 transition ${
                    form.projectType === "Personal"
                      ? "border-violet-500 bg-violet-950/30"
                      : "border-zinc-700 bg-zinc-900"
                  } disabled:cursor-not-allowed`}
                >
                  <h3 className="font-semibold">
                    🔒 Personal Project
                  </h3>

                  <p className="text-zinc-400 text-sm mt-2">
                    Only you can access and manage this project.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={Boolean(editingId)}
                  onClick={() =>
                    setForm({
                      ...form,
                      projectType: "Shared",
                    })
                  }
                  className={`text-left border rounded-xl p-4 transition ${
                    form.projectType === "Shared"
                      ? "border-violet-500 bg-violet-950/30"
                      : "border-zinc-700 bg-zinc-900"
                  } disabled:cursor-not-allowed`}
                >
                  <h3 className="font-semibold">
                    👥 Shared Project
                  </h3>

                  <p className="text-zinc-400 text-sm mt-2">
                    Collaborate with members of your team.
                  </p>
                </button>

              </div>

              {editingId && (
                <p className="text-zinc-500 text-xs mt-2">
                  Project type and team cannot be changed after creation.
                </p>
              )}
            </div>

            {/* Team selection */}
            {form.projectType === "Shared" && (
              <div>

                <label className="block mb-2">
                  Select Team
                </label>

                <select
                  className={inputStyle}
                  value={form.team}
                  disabled={Boolean(editingId)}
                  required={!editingId}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      team: e.target.value,
                    })
                  }
                >
                  <option value="">
                    Choose a team
                  </option>

                  {manageableTeams.map((team) => (
                    <option
                      key={team._id}
                      value={team._id}
                    >
                      {team.name}
                    </option>
                  ))}
                </select>

                {!editingId && manageableTeams.length === 0 && (
                  <div className="bg-yellow-950/30 border border-yellow-900 rounded-lg p-4 mt-3">

                    <p className="text-yellow-400 text-sm">
                      You must be a team Owner or Admin to create a shared project.
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        router.push("/dashboard/team")
                      }
                      className="text-violet-400 text-sm mt-2 hover:underline"
                    >
                      Manage Teams →
                    </button>

                  </div>
                )}

              </div>
            )}

            {/* Status, priority and deadline */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

              <div>
                <label className="block mb-2">
                  Status
                </label>

                <select
                  className={inputStyle}
                  value={form.status}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status: e.target.value,
                    })
                  }
                >
                  <option>Planning</option>
                  <option>In Progress</option>
                  <option>Completed</option>
                </select>
              </div>

              <div>
                <label className="block mb-2">
                  Priority
                </label>

                <select
                  className={inputStyle}
                  value={form.priority}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      priority: e.target.value,
                    })
                  }
                >
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                </select>
              </div>

              <div>
                <label className="block mb-2">
                  Deadline
                </label>

                <input
                  type="date"
                  className={inputStyle}
                  value={form.deadline}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      deadline: e.target.value,
                    })
                  }
                />
              </div>

            </div>

            <div className="flex gap-3">

              <button
                type="submit"
                disabled={
                  saving ||
                  (
                    !editingId &&
                    form.projectType === "Shared" &&
                    manageableTeams.length === 0
                  )
                }
                className="bg-violet-600 hover:bg-violet-700 px-5 py-3 rounded-lg disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                  ? "Save Changes"
                  : "Create Project"}
              </button>

              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="bg-zinc-800 hover:bg-zinc-700 px-5 py-3 rounded-lg"
              >
                Cancel
              </button>

            </div>

          </form>
        )}

        {/* Project filters */}
        <div className="flex flex-wrap gap-3 mb-6">

          {(["All", "Personal", "Shared"] as ProjectFilter[]).map(
            (item) => (
              <button
                key={item}
                onClick={() => setFilter(item)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                  filter === item
                    ? "bg-violet-600 text-white"
                    : "bg-zinc-800 text-zinc-400 hover:text-white"
                }`}
              >
                {item === "All"
                  ? `All Projects (${projects.length})`
                  : item === "Personal"
                  ? `Personal (${personalProjects.length})`
                  : `Shared (${sharedProjects.length})`}
              </button>
            )
          )}

        </div>

        {/* Project list */}
        {loading ? (
          <p className="text-zinc-400 py-10 text-center">
            Loading projects...
          </p>
        ) : filteredProjects.length === 0 ? (

          <div className="border border-zinc-800 rounded-xl text-center py-20">

            <div className="text-4xl mb-4">
              📁
            </div>

            <h2 className="text-xl font-semibold">
              {error
                ? "Unable to display projects"
                : `No ${filter === "All" ? "" : filter.toLowerCase() + " "}projects yet`}
            </h2>

            <p className="text-zinc-500 mt-2">
              {error
                ? "Try refreshing your project list."
                : "Create a project to get started."}
            </p>

            <button
              onClick={error ? loadData : openCreateForm}
              className="bg-violet-600 hover:bg-violet-700 px-5 py-3 rounded-lg mt-5"
            >
              {error ? "Retry" : "+ Create Project"}
            </button>

          </div>

        ) : (

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">

            {filteredProjects.map((project) => (

              <div
                key={project._id}
                className="bg-[#111113] border border-zinc-800 hover:border-zinc-700 rounded-xl p-6 transition flex flex-col"
              >

                {/* Project type and role */}
                <div className="flex justify-between items-center gap-2 mb-4">

                  <span
                    className={`text-xs px-3 py-1 rounded-full ${
                      project.isShared
                        ? "bg-violet-950 text-violet-400"
                        : "bg-zinc-800 text-zinc-300"
                    }`}
                  >
                    {project.isShared
                      ? "👥 Shared"
                      : "🔒 Personal"}
                  </span>

                  <span
                    className={`text-xs px-3 py-1 rounded-full ${
                      project.myRole === "Owner"
                        ? "bg-yellow-950 text-yellow-400"
                        : project.myRole === "Admin"
                        ? "bg-blue-950 text-blue-400"
                        : "bg-zinc-800 text-zinc-300"
                    }`}
                  >
                    {project.myRole}
                  </span>

                </div>

                <h2 className="text-xl font-bold break-words">
                  {project.name}
                </h2>

                {project.isShared && (
                  <p className="text-violet-400 text-sm mt-2">
                    Team: {project.teamName || "Shared Team"}
                  </p>
                )}

                <p className="text-zinc-400 mt-3 min-h-12 break-words">
                  {project.description || "No description"}
                </p>

                {/* Status and priority */}
                <div className="flex flex-wrap gap-2 mt-5">

                  <span
                    className={`px-3 py-1 rounded-full text-sm ${
                      project.status === "Completed"
                        ? "bg-green-950 text-green-400"
                        : project.status === "In Progress"
                        ? "bg-blue-950 text-blue-400"
                        : "bg-zinc-800 text-zinc-300"
                    }`}
                  >
                    {project.status}
                  </span>

                  <span
                    className={`px-3 py-1 rounded-full text-sm ${
                      project.priority === "High"
                        ? "bg-red-950 text-red-400"
                        : project.priority === "Medium"
                        ? "bg-yellow-950 text-yellow-400"
                        : "bg-green-950 text-green-400"
                    }`}
                  >
                    {project.priority} Priority
                  </span>

                </div>

                <p className="text-sm text-zinc-500 mt-5">
                  Deadline:{" "}
                  {project.deadline
                    ? new Date(project.deadline).toLocaleDateString(
                        "en-IN",
                        { timeZone: "UTC" }
                      )
                    : "Not set"}
                </p>

                {/* Permissions */}
                {!project.canManage && (
                  <div className="text-xs text-zinc-500 bg-zinc-900 rounded-lg p-3 mt-4">
                    You can view this project and update your assigned tasks.
                  </div>
                )}

                {/* Project actions */}
                <div className="mt-auto pt-6">

                  <div className="border-t border-zinc-800 pt-4 flex flex-wrap gap-2">

                    <button
  onClick={() =>
    router.push(`/dashboard/tasks?project=${project._id}`)
  }
  className="bg-violet-950 text-violet-400 hover:bg-violet-900 px-4 py-2 rounded-lg text-sm"
>
  View Tasks
</button>

                    {project.canManage && (
                      <>
                        <button
                          onClick={() => handleEdit(project)}
                          disabled={saving || deletingId === project._id}
                          className="bg-zinc-800 px-4 py-2 rounded-lg hover:bg-zinc-700 text-sm disabled:opacity-50"
                        >
                          Edit
                        </button>

                        <button
                          onClick={() => handleDelete(project)}
                          disabled={saving || deletingId !== null}
                          className="bg-red-950 text-red-400 px-4 py-2 rounded-lg hover:bg-red-900 text-sm disabled:opacity-50"
                        >
                          {deletingId === project._id
                            ? "Deleting..."
                            : "Delete"}
                        </button>
                      </>
                    )}

                  </div>

                </div>

              </div>

            ))}

          </div>

        )}

        <footer className="text-center text-zinc-600 text-sm mt-12 pb-4">
          DevFlow — Developer Collaboration Workspace
        </footer>

      </main>

    </div>
  );
}
