
"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type Role = "Owner" | "Admin" | "Member";

interface User {
  _id: string;
  name: string;
  email: string;
}

interface Member {
  user: User | null;
  role: Role;
  joinedAt: string;
}

interface Team {
  _id: string;
  name: string;
  description: string;
  owner: User;
  members: Member[];
}

const emptyForm = {
  name: "",
  description: "",
};

export default function TeamPage() {
  const router = useRouter();

  const [teams, setTeams] = useState<Team[]>([]);
  const [userId, setUserId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const [addingMemberTo, setAddingMemberTo] =
    useState<string | null>(null);

  const [memberEmail, setMemberEmail] = useState("");

  // Authenticated API requests
  const apiRequest = async (
    path: string,
    options: RequestInit = {}
  ) => {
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
  };

  // Fetch teams
  const fetchTeams = async () => {
    const data = await apiRequest("/api/teams");
    setTeams(data);
  };

  // Load user and teams
  useEffect(() => {
    const loadData = async () => {
      try {
        const profile = await apiRequest("/api/profile");

        const currentUserId =
          profile.user?._id ||
          profile.user?.id ||
          profile.user?.userId;

        if (!currentUserId) {
          throw new Error("Unable to identify your account.");
        }

        setUserId(currentUserId);

        await fetchTeams();
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Find current user's team role
  const getMyRole = (team: Team): Role | undefined => {
    return team.members.find(
      (member) => member.user?._id === userId
    )?.role;
  };

  // Clear notification messages
  const clearMessages = () => {
    setError("");
    setSuccess("");
  };

  // Reset team form
  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
  };

  // Create or update team
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearMessages();
    setSaving(true);

    try {
      await apiRequest(
        editingId
          ? `/api/teams/${editingId}`
          : "/api/teams",
        {
          method: editingId ? "PUT" : "POST",
          body: JSON.stringify(form),
        }
      );

      setSuccess(
        editingId
          ? "Team updated successfully."
          : "Team created successfully."
      );

      resetForm();
      await fetchTeams();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // Open edit form
  const handleEdit = (team: Team) => {
    clearMessages();

    setEditingId(team._id);

    setForm({
      name: team.name,
      description: team.description || "",
    });

    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // Delete team
  const handleDelete = async (teamId: string) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this team?\n\nThis will permanently delete all shared projects and tasks associated with this team. This action cannot be undone."
      )
    ) {
      return;
    }

    clearMessages();
    setSaving(true);

    try {
      await apiRequest(`/api/teams/${teamId}`, {
        method: "DELETE",
      });

      if (editingId === teamId) {
        resetForm();
      }

      if (addingMemberTo === teamId) {
        setAddingMemberTo(null);
        setMemberEmail("");
      }

      setSuccess("Team deleted successfully.");

      await fetchTeams();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // Add team member
  const handleAddMember = async (
    e: FormEvent,
    teamId: string
  ) => {
    e.preventDefault();

    clearMessages();
    setSaving(true);

    try {
      await apiRequest(`/api/teams/${teamId}/members`, {
        method: "POST",
        body: JSON.stringify({
          email: memberEmail.trim(),
        }),
      });

      setMemberEmail("");
      setAddingMemberTo(null);

      setSuccess("Member added successfully.");

      await fetchTeams();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // Change member role
  const handleRoleChange = async (
    teamId: string,
    memberId: string,
    role: Role
  ) => {
    clearMessages();
    setSaving(true);

    try {
      await apiRequest(
        `/api/teams/${teamId}/members/${memberId}`,
        {
          method: "PUT",
          body: JSON.stringify({ role }),
        }
      );

      setSuccess("Member role updated successfully.");

      await fetchTeams();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // Remove member
  const handleRemoveMember = async (
    teamId: string,
    memberId: string
  ) => {
    if (
      !window.confirm(
        "Are you sure you want to remove this member?\n\nThey will lose access to shared projects, and their assigned tasks will become unassigned."
      )
    ) {
      return;
    }

    clearMessages();
    setSaving(true);

    try {
      await apiRequest(
        `/api/teams/${teamId}/members/${memberId}`,
        {
          method: "DELETE",
        }
      );

      setSuccess("Member removed successfully.");

      await fetchTeams();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // Logout
  const handleLogout = () => {
    localStorage.removeItem("devflow_token");
    router.replace("/");
  };

  // Calculate statistics
  const totalMembers = new Set(
    teams.flatMap((team) =>
      team.members.flatMap((member) =>
        member.user ? [member.user._id] : []
      )
    )
  ).size;

  const ownedTeams = teams.filter(
    (team) => getMyRole(team) === "Owner"
  ).length;

  const inputStyle =
    "w-full bg-zinc-900 border border-zinc-700 rounded-lg p-3 text-white outline-none focus:border-violet-500";

  const getRoleStyle = (role: Role) => {
    if (role === "Owner") {
      return "bg-violet-500/10 text-violet-400";
    }

    if (role === "Admin") {
      return "bg-blue-500/10 text-blue-400";
    }

    return "bg-zinc-800 text-zinc-300";
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-white">

      {/* Navigation */}
      <header className="border-b border-zinc-800 bg-[#111113] px-6 py-4">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <h1 className="text-2xl font-bold">
            Dev<span className="text-violet-500">Flow</span>
          </h1>

          <nav className="flex flex-wrap items-center gap-2">

            <button
              onClick={() => router.push("/dashboard")}
              className="px-4 py-2 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              Overview
            </button>

            <button
              onClick={() => router.push("/dashboard/projects")}
              className="px-4 py-2 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              Projects
            </button>

            <button
              onClick={() => router.push("/dashboard/tasks")}
              className="px-4 py-2 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              My Tasks
            </button>

            <button
              className="bg-violet-600 px-4 py-2 rounded-lg"
            >
              Team
            </button>

          </nav>

          <button
            onClick={handleLogout}
            className="bg-red-950 text-red-400 px-4 py-2 rounded-lg hover:bg-red-900"
          >
            Logout
          </button>

        </div>

      </header>

      <main className="max-w-7xl mx-auto p-6 md:p-8">

        {/* Page heading */}
        <div className="flex flex-wrap justify-between items-center gap-4 mb-8">

          <div>
            <h2 className="text-3xl font-bold">
              Teams
            </h2>

            <p className="text-zinc-400 mt-2">
              Manage your development teams and collaborate with developers.
            </p>
          </div>

          <button
            disabled={loading || saving}
            onClick={() => {
              clearMessages();
              setForm(emptyForm);
              setEditingId(null);
              setShowForm(true);
            }}
            className="bg-violet-600 hover:bg-violet-700 px-5 py-3 rounded-lg font-medium disabled:opacity-50"
          >
            + Create Team
          </button>

        </div>

        {/* Notifications */}
        {error && (
          <div className="bg-red-950/60 border border-red-900 text-red-400 p-4 rounded-lg mb-6 flex justify-between gap-3">
            <span>{error}</span>

            <button onClick={() => setError("")}>
              ✕
            </button>
          </div>
        )}

        {success && (
          <div className="bg-green-950/60 border border-green-900 text-green-400 p-4 rounded-lg mb-6 flex justify-between gap-3">
            <span>{success}</span>

            <button onClick={() => setSuccess("")}>
              ✕
            </button>
          </div>
        )}

        {/* Statistics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">

          {[
            {
              label: "My Teams",
              value: teams.length,
              color: "text-violet-400",
            },
            {
              label: "Team Members",
              value: totalMembers,
              color: "text-blue-400",
            },
            {
              label: "Teams I Own",
              value: ownedTeams,
              color: "text-green-400",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-[#111113] border border-zinc-800 rounded-xl p-6"
            >
              <p className="text-zinc-400 text-sm">
                {item.label}
              </p>

              <h3 className={`text-4xl font-bold mt-3 ${item.color}`}>
                {loading ? "—" : item.value}
              </h3>
            </div>
          ))}

        </div>

        {/* Create and edit team form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="bg-[#111113] border border-zinc-800 rounded-xl p-6 mb-8 space-y-4"
          >

            <h3 className="text-xl font-semibold">
              {editingId ? "Edit Team" : "Create New Team"}
            </h3>

            <div>
              <label className="block mb-2">
                Team Name
              </label>

              <input
                className={inputStyle}
                placeholder="Enter team name"
                value={form.name}
                onChange={(e) =>
                  setForm({
                    ...form,
                    name: e.target.value,
                  })
                }
                maxLength={100}
                required
              />
            </div>

            <div>
              <label className="block mb-2">
                Description
              </label>

              <textarea
                className={inputStyle}
                placeholder="Describe your team"
                value={form.description}
                onChange={(e) =>
                  setForm({
                    ...form,
                    description: e.target.value,
                  })
                }
                maxLength={500}
                rows={4}
              />
            </div>

            <div className="flex gap-3">

              <button
                type="submit"
                disabled={saving}
                className="bg-violet-600 hover:bg-violet-700 px-5 py-3 rounded-lg disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                  ? "Save Changes"
                  : "Create Team"}
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={resetForm}
                className="bg-zinc-800 hover:bg-zinc-700 px-5 py-3 rounded-lg"
              >
                Cancel
              </button>

            </div>

          </form>
        )}

        {/* Teams */}
        {loading ? (

          <div className="text-center py-20">

            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-zinc-800 border-t-violet-500" />

            <p className="text-zinc-400">
              Loading your teams...
            </p>

          </div>

        ) : teams.length === 0 ? (

          <div className="bg-[#111113] border border-zinc-800 rounded-xl text-center py-20">

            <div className="text-5xl mb-5">
              👥
            </div>

            <h3 className="text-xl font-semibold">
              {error ? "Unable to load teams" : "No teams yet"}
            </h3>

            <p className="text-zinc-500 mt-2">
              {error
                ? "Please refresh the page and try again."
                : "Create your first team to get started."}
            </p>

            <button
              onClick={() => {
                if (error) {
                  window.location.reload();
                } else {
                  setEditingId(null);
                  setForm(emptyForm);
                  setShowForm(true);
                }
              }}
              className="mt-6 bg-violet-600 hover:bg-violet-700 px-5 py-3 rounded-lg"
            >
              {error ? "Try Again" : "+ Create Team"}
            </button>

          </div>

        ) : (

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">

            {teams.map((team) => {

              const myRole = getMyRole(team);

              const canManage =
                myRole === "Owner" || myRole === "Admin";

              return (
                <div
                  key={team._id}
                  className="bg-[#111113] border border-zinc-800 rounded-xl p-6"
                >

                  {/* Team details */}
                  <div className="flex justify-between items-start gap-4">

                    <div className="flex items-center gap-3 min-w-0">

                      <div className="w-12 h-12 shrink-0 rounded-xl bg-violet-500/10 text-violet-400 flex items-center justify-center text-2xl">
                        👥
                      </div>

                      <div className="min-w-0">

                        <h3 className="text-xl font-bold break-words">
                          {team.name}
                        </h3>

                        <p className="text-zinc-500 text-sm mt-1">
                          {team.members.length} member
                          {team.members.length !== 1 ? "s" : ""}
                        </p>

                      </div>

                    </div>

                    {myRole && (
                      <span
                        className={`px-3 py-1 rounded-full text-xs ${getRoleStyle(myRole)}`}
                      >
                        {myRole}
                      </span>
                    )}

                  </div>

                  <p className="text-zinc-400 mt-5 text-sm break-words">
                    {team.description || "No description"}
                  </p>

                  <div className="border-t border-zinc-800 my-6" />

                  {/* Members heading */}
                  <div className="flex justify-between items-center gap-3 mb-5">

                    <h4 className="font-semibold">
                      Team Members
                    </h4>

                    {canManage && (
                      <button
                        disabled={saving}
                        onClick={() => {
                          clearMessages();

                          setAddingMemberTo(
                            addingMemberTo === team._id
                              ? null
                              : team._id
                          );

                          setMemberEmail("");
                        }}
                        className="bg-violet-600 hover:bg-violet-700 px-3 py-2 rounded-lg text-sm disabled:opacity-50"
                      >
                        + Add Member
                      </button>
                    )}

                  </div>

                  {/* Add member form */}
                  {addingMemberTo === team._id && canManage && (
                    <form
                      onSubmit={(e) =>
                        handleAddMember(e, team._id)
                      }
                      className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 mb-5"
                    >

                      <label className="block text-sm mb-2">
                        Registered User Email
                      </label>

                      <input
                        type="email"
                        className={inputStyle}
                        placeholder="developer@example.com"
                        value={memberEmail}
                        onChange={(e) =>
                          setMemberEmail(e.target.value)
                        }
                        required
                      />

                      <p className="text-xs text-zinc-500 mt-2">
                        The user must already have a DevFlow account.
                      </p>

                      <div className="flex gap-2 mt-4">

                        <button
                          type="submit"
                          disabled={saving}
                          className="bg-violet-600 px-4 py-2 rounded-lg text-sm disabled:opacity-50"
                        >
                          {saving ? "Adding..." : "Add Member"}
                        </button>

                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setAddingMemberTo(null);
                            setMemberEmail("");
                          }}
                          className="bg-zinc-800 px-4 py-2 rounded-lg text-sm"
                        >
                          Cancel
                        </button>

                      </div>

                    </form>
                  )}

                  {/* Member list */}
                  <div className="space-y-3">

                    {team.members.map((member, index) => {

                      const memberUser = member.user;

                      if (!memberUser) {
                        return (
                          <div
                            key={`missing-${index}`}
                            className="text-zinc-500 text-sm p-3"
                          >
                            Unavailable user
                          </div>
                        );
                      }

                      const canRemove =
                        member.role !== "Owner" &&
                        (
                          myRole === "Owner" ||
                          (
                            myRole === "Admin" &&
                            member.role === "Member"
                          )
                        );

                      return (
                        <div
                          key={memberUser._id}
                          className="bg-zinc-900 border border-zinc-800 rounded-lg p-3"
                        >

                          <div className="flex items-center gap-3">

                            <div className="w-10 h-10 shrink-0 rounded-full bg-violet-500/10 text-violet-400 flex items-center justify-center font-bold">

                              {(memberUser.name || memberUser.email)
                                .charAt(0)
                                .toUpperCase()}

                            </div>

                            <div className="flex-1 min-w-0">

                              <p className="font-medium text-sm break-words">

                                {memberUser.name || "Developer"}

                                {memberUser._id === userId && (
                                  <span className="text-zinc-500 text-xs ml-2">
                                    (You)
                                  </span>
                                )}

                              </p>

                              <p className="text-zinc-500 text-xs break-all">
                                {memberUser.email}
                              </p>

                            </div>

                            <span
                              className={`px-3 py-1 rounded-full text-xs ${getRoleStyle(member.role)}`}
                            >
                              {member.role}
                            </span>

                          </div>

                          {/* Member management controls */}
                          {(myRole === "Owner" &&
                            member.role !== "Owner") ||
                          canRemove ? (

                            <div className="flex flex-wrap gap-2 mt-3 pl-0 sm:pl-12">

                              {myRole === "Owner" &&
                                member.role !== "Owner" && (

                                <select
                                  value={member.role}
                                  disabled={saving}
                                  onChange={(e) =>
                                    handleRoleChange(
                                      team._id,
                                      memberUser._id,
                                      e.target.value as Role
                                    )
                                  }
                                  className="bg-zinc-800 border border-zinc-700 text-zinc-300 rounded-lg px-3 py-2 text-xs"
                                >
                                  <option value="Member">
                                    Member
                                  </option>

                                  <option value="Admin">
                                    Admin
                                  </option>
                                </select>

                              )}

                              {canRemove && (
                                <button
                                  disabled={saving}
                                  onClick={() =>
                                    handleRemoveMember(
                                      team._id,
                                      memberUser._id
                                    )
                                  }
                                  className="bg-red-950/60 text-red-400 hover:bg-red-900 px-3 py-2 rounded-lg text-xs disabled:opacity-50"
                                >
                                  Remove
                                </button>
                              )}

                            </div>

                          ) : null}

                        </div>
                      );
                    })}

                  </div>

                  {/* Team management buttons */}
                  {canManage && (
                    <>

                      <div className="border-t border-zinc-800 my-6" />

                      <div className="flex flex-wrap gap-3">

                        <button
                          disabled={saving}
                          onClick={() => handleEdit(team)}
                          className="bg-zinc-800 hover:bg-zinc-700 px-4 py-2 rounded-lg text-sm"
                        >
                          Edit Team
                        </button>

                        {myRole === "Owner" && (
                          <button
                            disabled={saving}
                            onClick={() =>
                              handleDelete(team._id)
                            }
                            className="bg-red-950 text-red-400 hover:bg-red-900 px-4 py-2 rounded-lg text-sm"
                          >
                            Delete Team
                          </button>
                        )}

                      </div>

                    </>
                  )}

                </div>
              );
            })}

          </div>

        )}

        <footer className="text-center text-zinc-600 text-xs mt-12">
          DevFlow · Team Collaboration Workspace
        </footer>

      </main>

    </div>
  );
}
