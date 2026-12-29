
"use client";

import {
  useEffect,
  useState,
  useCallback,
  FormEvent,
} from "react";

import { useRouter } from "next/navigation";

import {
  DndContext,
  useDraggable,
  useDroppable,
  DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";

import { CSS } from "@dnd-kit/utilities";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type Status = "To Do" | "In Progress" | "Done";
type Priority = "Low" | "Medium" | "High";
type Role = "Owner" | "Admin" | "Member";

interface User {
  _id: string;
  name: string;
  email: string;
}

interface TeamMember {
  user: User | null;
  role: Role;
}

interface Team {
  _id: string;
  name: string;
  members: TeamMember[];
}

interface Project {
  _id: string;
  name: string;
  owner: string;
  team: string | null;
  teamName: string | null;
  myRole: Role;
  canManage: boolean;
  isShared: boolean;
}

interface Task {
  _id: string;
  title: string;
  description: string;
  project: string;
  status: Status;
  priority: Priority;
  deadline: string | null;
  assignedTo: User | null;
  completedAt: string | null;
  myRole: Role;
  canManage: boolean;
  canUpdateStatus: boolean;
  isAssignedToMe: boolean;
  isShared: boolean;
}

const columns: Status[] = [
  "To Do",
  "In Progress",
  "Done",
];

const emptyForm = {
  title: "",
  description: "",
  status: "To Do" as Status,
  priority: "Medium" as Priority,
  deadline: "",
  assignedTo: "",
};

const priorityColors = {
  High: "bg-red-500/10 text-red-400",
  Medium: "bg-yellow-500/10 text-yellow-400",
  Low: "bg-green-500/10 text-green-400",
};

const statusColors = {
  "To Do": "bg-zinc-400",
  "In Progress": "bg-blue-400",
  Done: "bg-green-400",
};

const inputClass =
  "w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-3 text-white outline-none focus:border-violet-500 disabled:opacity-50";

// Individual task card

function TaskCard({
  task,
  busy,
  onEdit,
  onDelete,
  onStatusChange,
}: {
  task: Task;
  busy: boolean;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  onStatusChange: (id: string, status: Status) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    isDragging,
  } = useDraggable({
    id: task._id,
    disabled: !task.canUpdateStatus || busy,
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    zIndex: isDragging ? 50 : 1,
    position: "relative" as const,
    opacity: isDragging ? 0.8 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="rounded-xl border border-zinc-700 bg-zinc-800 p-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">

        <h3 className="font-semibold text-white break-words min-w-0">
          {task.title}
        </h3>

        {task.canUpdateStatus && (
          <button
            {...listeners}
            {...attributes}
            disabled={busy}
            aria-label="Drag task"
            className="cursor-grab touch-none text-xl text-zinc-400 active:cursor-grabbing disabled:opacity-50"
          >
            ⠿
          </button>
        )}

      </div>

      {task.description && (
        <p className="mt-2 break-words text-sm text-zinc-400">
          {task.description}
        </p>
      )}

      <div className="flex flex-wrap gap-2 mt-3">

        <span
          className={`rounded-full px-3 py-1 text-xs ${priorityColors[task.priority]}`}
        >
          {task.priority} Priority
        </span>

        {task.isAssignedToMe && (
          <span className="rounded-full bg-violet-500/10 text-violet-400 px-3 py-1 text-xs">
            Assigned to me
          </span>
        )}

      </div>

      {task.deadline && (
        <p className="mt-3 text-xs text-zinc-400">
          Deadline:{" "}
          {new Date(task.deadline).toLocaleDateString(
            "en-IN",
            { timeZone: "UTC" }
          )}
        </p>
      )}

      {/* Assigned developer */}

      <div className="mt-4 rounded-lg bg-zinc-900 p-3">

        <p className="text-xs text-zinc-500 mb-2">
          Assigned To
        </p>

        {task.assignedTo ? (
          <div className="flex items-center gap-3">

            <div className="h-9 w-9 shrink-0 rounded-full bg-violet-600/20 text-violet-400 flex items-center justify-center font-semibold">
              {(task.assignedTo.name || "U")
                .charAt(0)
                .toUpperCase()}
            </div>

            <div className="min-w-0">

              <p className="text-sm font-medium truncate">
                {task.assignedTo.name}
              </p>

              <p className="text-xs text-zinc-500 truncate">
                {task.assignedTo.email}
              </p>

            </div>

          </div>
        ) : (
          <p className="text-sm text-zinc-500">
            Unassigned
          </p>
        )}

      </div>

      {task.status === "Done" && task.completedAt && (
        <p className="mt-3 text-xs text-green-400">
          Completed:{" "}
          {new Date(task.completedAt).toLocaleDateString(
            "en-IN"
          )}
        </p>
      )}

      {/* Accessible status control */}

      {task.canUpdateStatus && (
        <div className="mt-3">

          <label className="text-xs text-zinc-500 block mb-1">
            Move to
          </label>

          <select
            value={task.status}
            disabled={busy}
            onChange={(e) =>
              onStatusChange(
                task._id,
                e.target.value as Status
              )
            }
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs disabled:opacity-50"
          >
            {columns.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>

        </div>
      )}

      {/* Role-based actions */}

      {task.canManage ? (
        <div className="mt-4 flex justify-end gap-4 border-t border-zinc-700 pt-3">

          <button
            disabled={busy}
            onClick={() => onEdit(task)}
            className="text-sm text-violet-400 hover:text-violet-300 disabled:opacity-50"
          >
            Edit
          </button>

          <button
            disabled={busy}
            onClick={() => onDelete(task._id)}
            className="text-sm text-red-400 hover:text-red-300 disabled:opacity-50"
          >
            Delete
          </button>

        </div>
      ) : (
        <p className="mt-4 border-t border-zinc-700 pt-3 text-xs text-zinc-500">

          {task.canUpdateStatus
            ? "You can update this task's status."
            : "View-only task"}

        </p>
      )}

    </div>
  );
}

// Kanban column

function KanbanColumn({
  status,
  tasks,
  busy,
  onEdit,
  onDelete,
  onStatusChange,
}: {
  status: Status;
  tasks: Task[];
  busy: boolean;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  onStatusChange: (id: string, status: Status) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    disabled: busy,
  });

  return (
    <div
      ref={setNodeRef}
      className={`min-h-[450px] rounded-2xl border p-4 transition-colors ${
        isOver
          ? "border-violet-500 bg-violet-500/10"
          : "border-zinc-800 bg-zinc-900"
      }`}
    >

      <div className="mb-5 flex items-center gap-3">

        <span
          className={`h-3 w-3 rounded-full ${statusColors[status]}`}
        />

        <h2 className="font-semibold">{status}</h2>

        <span className="ml-auto rounded-lg bg-zinc-800 px-2 py-1 text-xs text-zinc-400">
          {tasks.length}
        </span>

      </div>

      <div className="space-y-3">

        {tasks.map((task) => (
          <TaskCard
            key={task._id}
            task={task}
            busy={busy}
            onEdit={onEdit}
            onDelete={onDelete}
            onStatusChange={onStatusChange}
          />
        ))}

        {tasks.length === 0 && (
          <div className="rounded-xl border border-dashed border-zinc-700 py-10 text-center text-sm text-zinc-500">
            No tasks yet
          </div>
        )}

      </div>

    </div>
  );
}

// Main Tasks page

export default function TasksPage() {
  const router = useRouter();

  const [projects, setProjects] = useState<Project[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(
    null
  );

  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedProject, setSelectedProject] = useState("");

  const [filter, setFilter] = useState<"All" | "Mine">(
    "All"
  );

  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [boardReady, setBoardReady] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(
    null
  );

  const [form, setForm] = useState(emptyForm);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  // API helper

  const apiRequest = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const token = localStorage.getItem("devflow_token");

      if (!token) {
        router.replace("/");
        throw new Error("Please log in.");
      }

      const response = await fetch(`${API}${path}`, {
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
        throw new Error(
          data.message || "Something went wrong."
        );
      }

      return data;
    },
    [router]
  );

  // Load projects, teams and user profile

  const loadWorkspace = useCallback(async () => {
    setInitialLoading(true);
    setError("");

    try {
      const [projectData, teamData, profileData] =
        await Promise.all([
          apiRequest("/api/projects"),
          apiRequest("/api/teams"),
          apiRequest("/api/profile"),
        ]);

      setProjects(projectData);
      setTeams(teamData);

      const user = profileData.user;

      setCurrentUser({
        _id: user?._id || user?.id || user?.userId || "",
        name: user?.name || "You",
        email: user?.email || "",
      });

      const requestedProject = new URLSearchParams(
        window.location.search
      ).get("project");

      const matchingProject = projectData.find(
        (project: Project) =>
          project._id === requestedProject
      );

      setSelectedProject(
        matchingProject?._id ||
        projectData[0]?._id ||
        ""
      );

      if (projectData.length === 0) {
        setLoading(false);
      }

    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    } finally {
      setInitialLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Current project and permissions

  const activeProject = projects.find(
    (project) => project._id === selectedProject
  );

  const activeTeam = teams.find(
    (team) => team._id === activeProject?.team
  );

  const canManageProject =
    activeProject?.canManage === true;

  const busy =
    saving || loading || initialLoading || showModal;

  // Available assignees

  const availableAssignees: User[] =
    activeProject?.isShared
      ? (activeTeam?.members || [])
          .map((member) => member.user)
          .filter((user): user is User => user !== null)
      : currentUser?._id
      ? [currentUser]
      : [];

  // Fetch tasks when project changes

  useEffect(() => {
    if (!selectedProject) {
      setTasks([]);
      setLoading(false);
      setBoardReady(false);
      return;
    }

    const controller = new AbortController();

    async function fetchTasks() {
      setLoading(true);
      setBoardReady(false);
      setError("");
      setTasks([]);

      try {
        const data = await apiRequest(
          `/api/tasks/project/${selectedProject}`,
          { signal: controller.signal }
        );

        if (!controller.signal.aborted) {
          setTasks(data);
          setBoardReady(true);
        }

      } catch (err) {
        if (!controller.signal.aborted) {
          setError((err as Error).message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchTasks();

    return () => controller.abort();

  }, [selectedProject, apiRequest]);

  // Refresh current board

  async function refreshBoard() {
    if (!selectedProject || busy) return;

    setLoading(true);
    setBoardReady(false);
    setError("");

    try {
      const [taskData, projectData, teamData] =
        await Promise.all([
          apiRequest(`/api/tasks/project/${selectedProject}`),
          apiRequest("/api/projects"),
          apiRequest("/api/teams"),
        ]);

      setTasks(taskData);
      setProjects(projectData);
      setTeams(teamData);
      setBoardReady(true);

    } catch (err) {
      setTasks([]);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  // Open create modal

  function openCreateModal() {
    if (!canManageProject || busy || !boardReady) return;

    setEditingTask(null);
    setForm({ ...emptyForm });
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  // Open edit modal

  function openEditModal(task: Task) {
    if (!task.canManage || busy) return;

    setEditingTask(task);

    setForm({
      title: task.title,
      description: task.description || "",
      status: task.status,
      priority: task.priority,
      deadline: task.deadline
        ? task.deadline.slice(0, 10)
        : "",
      assignedTo: task.assignedTo?._id || "",
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  }

  function closeModal() {
    if (saving) return;

    setShowModal(false);
    setEditingTask(null);
    setForm({ ...emptyForm });
    setError("");
  }

  // Create or update task

  async function handleSubmit(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (
      !selectedProject ||
      saving ||
      !canManageProject
    ) return;

    if (editingTask && !editingTask.canManage) return;

    if (!form.title.trim()) {
      setError("Task title is required.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        title: form.title.trim(),
        description: form.description,
        status: form.status,
        priority: form.priority,
        deadline: form.deadline || null,
        assignedTo: form.assignedTo || null,

        ...(!editingTask
          ? { project: selectedProject }
          : {}),
      };

      const data: Task = await apiRequest(
        editingTask
          ? `/api/tasks/${editingTask._id}`
          : "/api/tasks",
        {
          method: editingTask ? "PUT" : "POST",
          body: JSON.stringify(payload),
        }
      );

      if (editingTask) {
        setTasks((previous) =>
          previous.map((task) =>
            task._id === data._id ? data : task
          )
        );
      } else {
        setTasks((previous) => [data, ...previous]);
      }

      setSuccess(
        editingTask
          ? "Task updated successfully."
          : "Task created successfully."
      );

      setShowModal(false);
      setEditingTask(null);
      setForm({ ...emptyForm });

    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Delete task

  async function handleDelete(id: string) {
    const task = tasks.find((item) => item._id === id);

    if (!task?.canManage || busy) return;

    if (
      !window.confirm(
        `Permanently delete "${task.title}"?`
      )
    ) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest(`/api/tasks/${id}`, {
        method: "DELETE",
      });

      setTasks((previous) =>
        previous.filter((task) => task._id !== id)
      );

      setSuccess("Task deleted successfully.");

    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Update task status

  async function updateTaskStatus(
    taskId: string,
    newStatus: Status
  ) {
    if (busy || !columns.includes(newStatus)) return;

    const task = tasks.find(
      (item) => item._id === taskId
    );

    if (
      !task ||
      !task.canUpdateStatus ||
      task.status === newStatus
    ) return;

    setSaving(true);
    setError("");
    setSuccess("");

    // Optimistic update

    setTasks((previous) =>
      previous.map((item) =>
        item._id === taskId
          ? { ...item, status: newStatus }
          : item
      )
    );

    try {
      const updatedTask: Task = await apiRequest(
        `/api/tasks/${taskId}`,
        {
          method: "PUT",
          body: JSON.stringify({
            status: newStatus,
          }),
        }
      );

      setTasks((previous) =>
        previous.map((item) =>
          item._id === taskId
            ? updatedTask
            : item
        )
      );

      setSuccess("Task status updated.");

    } catch (err) {

      // Roll back failed update

      setTasks((previous) =>
        previous.map((item) =>
          item._id === taskId ? task : item
        )
      );

      setError((err as Error).message);

    } finally {
      setSaving(false);
    }
  }

  // Drag and drop

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    if (!over) return;

    const newStatus = String(over.id) as Status;

    if (!columns.includes(newStatus)) return;

    void updateTaskStatus(
      String(active.id),
      newStatus
    );
  }

  // Task statistics

  const completedTasks = tasks.filter(
    (task) => task.status === "Done"
  ).length;

  const assignedToMe = tasks.filter(
    (task) => task.isAssignedToMe
  );

  const progress =
    tasks.length === 0
      ? 0
      : Math.round(
          (completedTasks / tasks.length) * 100
        );

  const visibleTasks =
    filter === "Mine"
      ? assignedToMe
      : tasks;

  const stats = [
    {
      label: "Total Tasks",
      value: tasks.length,
      color: "text-violet-400",
    },
    {
      label: "To Do",
      value: tasks.filter(
        (task) => task.status === "To Do"
      ).length,
      color: "text-zinc-300",
    },
    {
      label: "In Progress",
      value: tasks.filter(
        (task) => task.status === "In Progress"
      ).length,
      color: "text-blue-400",
    },
    {
      label: "Completed",
      value: completedTasks,
      color: "text-green-400",
    },
    {
      label: "Assigned to Me",
      value: assignedToMe.length,
      color: "text-yellow-400",
    },
  ];

  function logout() {
    localStorage.removeItem("devflow_token");
    router.replace("/");
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white">

      {/* Navigation */}

      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 px-6 py-5">

        <h1 className="text-2xl font-bold text-violet-400">
          DevFlow
        </h1>

        <nav className="flex flex-wrap gap-6 text-sm">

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

          <span className="font-medium text-violet-400">
            My Tasks
          </span>

          <button
            onClick={() =>
              router.push("/dashboard/team")
            }
            className="text-zinc-400 hover:text-white"
          >
            Team
          </button>

        </nav>

        <button
          onClick={logout}
          className="rounded-lg border border-zinc-700 px-4 py-2 text-sm hover:bg-zinc-800"
        >
          Logout
        </button>

      </header>

      <main className="mx-auto max-w-[1600px] p-6 md:p-8">

        {/* Page heading */}

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">

          <div>

            <h1 className="text-3xl font-bold">
              Task Board
            </h1>

            <p className="mt-2 text-zinc-400">
              Manage tasks, assign developers and collaborate with your team.
            </p>

          </div>

          <div className="flex gap-3">

            <button
              onClick={refreshBoard}
              disabled={!selectedProject || busy}
              className="rounded-lg border border-zinc-700 px-4 py-3 text-sm hover:bg-zinc-800 disabled:opacity-50"
            >
              ↻ Refresh
            </button>

            {canManageProject && (
              <button
                onClick={openCreateModal}
                disabled={
                  !selectedProject ||
                  busy ||
                  !boardReady
                }
                className="rounded-lg bg-violet-600 px-5 py-3 font-medium hover:bg-violet-700 disabled:opacity-50"
              >
                + Add Task
              </button>
            )}

          </div>

        </div>

        {/* Error and success messages */}

        {error && !showModal && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400 flex justify-between gap-3"
          >
            <span>{error}</span>

            <button onClick={() => setError("")}>
              ✕
            </button>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-5 rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-400 flex justify-between gap-3"
          >
            <span>{success}</span>

            <button onClick={() => setSuccess("")}>
              ✕
            </button>
          </div>
        )}

        {/* Project selection */}

        <div className="mb-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">

          <label className="mb-2 block text-sm text-zinc-400">
            Select Project
          </label>

          <select
            value={selectedProject}
            disabled={busy}
            onChange={(e) => {
              setTasks([]);
              setBoardReady(false);
              setLoading(true);
              setError("");
              setSuccess("");
              setFilter("All");
              setSelectedProject(e.target.value);

              const url = new URL(window.location.href);

              url.searchParams.set(
                "project",
                e.target.value
              );

              window.history.replaceState(
                null,
                "",
                url.toString()
              );
            }}
            className={inputClass}
          >

            {projects.length === 0 && (
              <option value="">
                No projects available
              </option>
            )}

            {projects.map((project) => (
              <option
                key={project._id}
                value={project._id}
              >
                {project.isShared ? "👥" : "🔒"}{" "}
                {project.name}
              </option>
            ))}

          </select>

          {/* Project information */}

          {activeProject && (
            <div className="mt-4 flex flex-wrap items-center gap-3">

              <span
                className={`rounded-full px-3 py-1 text-xs ${
                  activeProject.isShared
                    ? "bg-violet-950 text-violet-400"
                    : "bg-zinc-800 text-zinc-300"
                }`}
              >
                {activeProject.isShared
                  ? "👥 Shared Project"
                  : "🔒 Personal Project"}
              </span>

              <span className="rounded-full bg-blue-950 text-blue-400 px-3 py-1 text-xs">
                {activeProject.myRole}
              </span>

              {activeProject.isShared && (
                <span className="text-sm text-zinc-400">
                  Team:{" "}
                  {activeProject.teamName ||
                    activeTeam?.name ||
                    "Shared Team"}
                </span>
              )}

            </div>
          )}

          {activeProject && !canManageProject && (
            <div className="mt-4 rounded-lg bg-violet-950/30 border border-violet-900 p-3 text-sm text-violet-300">
              You can view all project tasks and update the status of tasks assigned to you.
            </div>
          )}

          {/* Progress */}

          <div className="mt-5 flex justify-between text-sm">

            <span className="text-zinc-400">
              Project Progress
            </span>

            <span className="font-semibold text-violet-400">
              {boardReady ? `${progress}%` : "—"}
            </span>

          </div>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-800">

            <div
              className="h-full rounded-full bg-violet-500 transition-all duration-500"
              style={{
                width: `${boardReady ? progress : 0}%`,
              }}
            />

          </div>

          <p className="mt-2 text-xs text-zinc-500">
            {boardReady
              ? `${completedTasks} of ${tasks.length} tasks completed`
              : "Project progress unavailable"}
          </p>

        </div>

        {/* Statistics */}

        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">

          {stats.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-zinc-800 bg-zinc-900 p-5"
            >

              <p className="text-sm text-zinc-400">
                {item.label}
              </p>

              <h2 className={`mt-2 text-3xl font-bold ${item.color}`}>
                {boardReady ? item.value : "—"}
              </h2>

            </div>
          ))}

        </div>

        {/* Task filters */}

        <div className="mb-6 flex flex-wrap gap-3">

          <button
            disabled={busy}
            onClick={() => setFilter("All")}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              filter === "All"
                ? "bg-violet-600 text-white"
                : "bg-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            All Tasks ({tasks.length})
          </button>

          <button
            disabled={busy}
            onClick={() => setFilter("Mine")}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              filter === "Mine"
                ? "bg-violet-600 text-white"
                : "bg-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            Assigned to Me ({assignedToMe.length})
          </button>

        </div>

        {/* Kanban board */}

        {initialLoading || loading ? (

          <p className="py-20 text-center text-zinc-400">
            Loading tasks...
          </p>

        ) : !selectedProject ? (

          <div className="rounded-xl border border-zinc-800 p-10 text-center">

            <p className="mb-4 text-zinc-400">
              {error
                ? "Unable to load your workspace."
                : "Create a project before adding tasks."}
            </p>

            <button
              onClick={() =>
                error
                  ? loadWorkspace()
                  : router.push("/dashboard/projects")
              }
              className="rounded-lg bg-violet-600 px-5 py-3"
            >
              {error ? "Retry" : "Go to Projects"}
            </button>

          </div>

        ) : !boardReady ? (

          <div className="rounded-xl border border-zinc-800 p-10 text-center">

            <p className="mb-4 text-zinc-400">
              Unable to load this project board.
            </p>

            <button
              onClick={refreshBoard}
              className="rounded-lg bg-violet-600 px-5 py-3"
            >
              Retry
            </button>

          </div>

        ) : (

          <DndContext
            sensors={sensors}
            onDragEnd={handleDragEnd}
          >

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">

              {columns.map((status) => (
                <KanbanColumn
                  key={status}
                  status={status}
                  tasks={visibleTasks.filter(
                    (task) => task.status === status
                  )}
                  busy={busy}
                  onEdit={openEditModal}
                  onDelete={handleDelete}
                  onStatusChange={updateTaskStatus}
                />
              ))}

            </div>

          </DndContext>

        )}

        <footer className="text-center text-zinc-600 text-sm mt-12 pb-4">
          DevFlow — Developer Collaboration Workspace
        </footer>

      </main>

      {/* Create and edit modal */}

      {showModal && (

        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">

          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-900 p-6">

            <div className="mb-6 flex items-center justify-between">

              <h2 className="text-xl font-bold">
                {editingTask
                  ? "Edit Task"
                  : "Create New Task"}
              </h2>

              <button
                disabled={saving}
                onClick={closeModal}
                className="text-2xl text-zinc-400 hover:text-white"
              >
                ×
              </button>

            </div>

            {error && (
              <p className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
                {error}
              </p>
            )}

            <form
              onSubmit={handleSubmit}
              className="space-y-4"
            >

              <div>

                <label className="mb-2 block text-sm text-zinc-400">
                  Task Title
                </label>

                <input
                  required
                  value={form.title}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      title: e.target.value,
                    })
                  }
                  placeholder="Enter task title"
                  className={inputClass}
                />

              </div>

              <div>

                <label className="mb-2 block text-sm text-zinc-400">
                  Description
                </label>

                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      description: e.target.value,
                    })
                  }
                  placeholder="Describe your task"
                  className={inputClass}
                />

              </div>

              {/* Task assignment */}

              <div>

                <label className="mb-2 block text-sm text-zinc-400">
                  Assign To
                </label>

                <select
                  value={form.assignedTo}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      assignedTo: e.target.value,
                    })
                  }
                  className={inputClass}
                >

                  <option value="">
                    Unassigned
                  </option>

                  {availableAssignees.map((user) => (
                    <option
                      key={user._id}
                      value={user._id}
                    >
                      {user.name}
                      {user._id === currentUser?._id
                        ? " (You)"
                        : user.email
                        ? ` — ${user.email}`
                        : ""}
                    </option>
                  ))}

                </select>

                <p className="text-xs text-zinc-500 mt-2">
                  {activeProject?.isShared
                    ? "Assign this task to a member of your project team."
                    : "Personal tasks can only be assigned to yourself."}
                </p>

              </div>

              <div className="grid grid-cols-2 gap-4">

                <div>

                  <label className="mb-2 block text-sm text-zinc-400">
                    Status
                  </label>

                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value as Status,
                      })
                    }
                    className={inputClass}
                  >
                    {columns.map((status) => (
                      <option key={status}>
                        {status}
                      </option>
                    ))}
                  </select>

                </div>

                <div>

                  <label className="mb-2 block text-sm text-zinc-400">
                    Priority
                  </label>

                  <select
                    value={form.priority}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        priority: e.target.value as Priority,
                      })
                    }
                    className={inputClass}
                  >
                    <option>Low</option>
                    <option>Medium</option>
                    <option>High</option>
                  </select>

                </div>

              </div>

              <div>

                <label className="mb-2 block text-sm text-zinc-400">
                  Deadline
                </label>

                <input
                  type="date"
                  value={form.deadline}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      deadline: e.target.value,
                    })
                  }
                  className={`${inputClass} [color-scheme:dark]`}
                />

              </div>

              <div className="flex justify-end gap-3 pt-4">

                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="rounded-lg border border-zinc-700 px-5 py-3 text-sm"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-violet-600 px-5 py-3 text-sm font-medium hover:bg-violet-700 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingTask
                    ? "Save Changes"
                    : "Create Task"}
                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </div>
  );
}
