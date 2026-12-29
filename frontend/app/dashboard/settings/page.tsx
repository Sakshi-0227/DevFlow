
"use client";

import { useEffect, useState, useCallback, FormEvent } from "react";
import { useRouter } from "next/navigation";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

interface User {
  _id: string;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

interface Stats {
  projects: number;
  tasks: number;
  teams: number;
}

export default function SettingsPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [name, setName] = useState("");

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [statsError, setStatsError] = useState("");

  const [stats, setStats] = useState<Stats | null>(null);

  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [visibility, setVisibility] = useState({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });

  const apiRequest = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const token = localStorage.getItem("devflow_token");

      if (!token) {
        router.replace("/");
        throw new Error("Please log in");
      }

      const response = await fetch(`${API_URL}${path}`, {
        ...options,
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...options.headers,
        },
      });

      if (response.status === 401) {
        localStorage.removeItem("devflow_token");
        router.replace("/");
        throw new Error("Session expired. Please log in again.");
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Something went wrong");
      }

      return data;
    },
    [router]
  );

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      setProfileError("");

      const data = await apiRequest("/api/users/profile");

      setUser(data.user);
      setName(data.user.name);
    } catch (error) {
      setProfileError(
        error instanceof Error
          ? error.message
          : "Unable to load profile"
      );
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  const loadStats = useCallback(async () => {
    try {
      setStatsError("");

      const [projects, tasks, teams] = await Promise.all([
        apiRequest("/api/projects"),
        apiRequest("/api/tasks"),
        apiRequest("/api/teams"),
      ]);

      const projectList = Array.isArray(projects)
        ? projects
        : projects.projects;

      const taskList = Array.isArray(tasks)
        ? tasks
        : tasks.tasks;

      const teamList = Array.isArray(teams)
        ? teams
        : teams.teams;

      if (
        !Array.isArray(projectList) ||
        !Array.isArray(taskList) ||
        !Array.isArray(teamList)
      ) {
        throw new Error("Unexpected workspace data");
      }

      setStats({
        projects: projectList.length,
        tasks: taskList.length,
        teams: teamList.length,
      });
    } catch (error) {
      setStatsError(
        error instanceof Error
          ? error.message
          : "Unable to load statistics"
      );
    }
  }, [apiRequest]);

  useEffect(() => {
    loadProfile();
    loadStats();
  }, [loadProfile, loadStats]);

  const handleProfileUpdate = async (e: FormEvent) => {
    e.preventDefault();

    setProfileError("");
    setProfileSuccess("");

    if (!name.trim() || name.trim().length > 100) {
      setProfileError("Name must contain 1 to 100 characters");
      return;
    }

    try {
      setSavingProfile(true);

      const data = await apiRequest("/api/users/profile", {
        method: "PUT",
        body: JSON.stringify({
          name: name.trim(),
        }),
      });

      setUser(data.user);
      setName(data.user.name);
      setProfileSuccess("Profile updated successfully");
    } catch (error) {
      setProfileError(
        error instanceof Error
          ? error.message
          : "Unable to update profile"
      );
    } finally {
      setSavingProfile(false);
    }
  };

  // Change password and invalidate the current session
  const handlePasswordUpdate = async (e: FormEvent) => {
    e.preventDefault();

    setPasswordError("");

    const {
      currentPassword,
      newPassword,
      confirmPassword,
    } = passwords;

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("All password fields are required");
      return;
    }

    if (
      newPassword.length < 8 ||
      new TextEncoder().encode(newPassword).length > 72
    ) {
      setPasswordError(
        "Password must be at least 8 characters and at most 72 bytes"
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match");
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordError(
        "New password must be different from your current password"
      );
      return;
    }

    try {
      setSavingPassword(true);

      const data = await apiRequest("/api/users/password", {
        method: "PUT",
        body: JSON.stringify(passwords),
      });

      // Remove the invalidated authentication token
      localStorage.removeItem("devflow_token");

      // Clear password fields
      setPasswords({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });

      setVisibility({
        currentPassword: false,
        newPassword: false,
        confirmPassword: false,
      });

      // Notify the user
      alert(
        (data.message || "Password changed successfully") +
        ". Please log in again with your new password."
      );

      // Redirect to the login page
      router.replace("/");

    } catch (error) {
      setPasswordError(
        error instanceof Error
          ? error.message
          : "Unable to change password"
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("devflow_token");
    router.replace("/");
  };

  const getInitials = (fullName: string) => {
    return fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join("");
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const passwordRules = [
    {
      label: "At least 8 characters",
      valid: passwords.newPassword.length >= 8,
    },
    {
      label: "Uppercase and lowercase letters",
      valid:
        /[A-Z]/.test(passwords.newPassword) &&
        /[a-z]/.test(passwords.newPassword),
    },
    {
      label: "Contains a number",
      valid: /[0-9]/.test(passwords.newPassword),
    },
    {
      label: "Contains a special character",
      valid: /[^A-Za-z0-9\s]/.test(passwords.newPassword),
    },
  ];

  const strength = passwordRules.filter(
    (rule) => rule.valid
  ).length;

  const strengthLabel =
    !passwords.newPassword
      ? "Not entered"
      : passwords.newPassword.length < 8
      ? "Weak"
      : strength <= 1
      ? "Weak"
      : strength === 2
      ? "Fair"
      : strength === 3
      ? "Good"
      : "Strong";

  const strengthColor =
    passwords.newPassword.length < 8 || strength <= 1
      ? "bg-red-500"
      : strength === 2
      ? "bg-orange-500"
      : strength === 3
      ? "bg-yellow-500"
      : "bg-emerald-500";

  const inputClass =
    "w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-white placeholder:text-zinc-600 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20";

  const navigation = [
    { label: "Overview", path: "/dashboard" },
    { label: "Projects", path: "/dashboard/projects" },
    { label: "My Tasks", path: "/dashboard/tasks" },
    { label: "Team", path: "/dashboard/team" },
    { label: "Activity", path: "/dashboard/activity" },
    { label: "Settings", path: "/dashboard/settings" },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-white">

      {/* Navigation */}
      <header className="border-b border-zinc-800 bg-zinc-900/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">

          <button
            onClick={() => router.push("/dashboard")}
            className="text-2xl font-bold text-violet-400"
          >
            DevFlow
          </button>

          <nav className="flex flex-wrap items-center gap-2">
            {navigation.map((item) => (
              <button
                key={item.path}
                onClick={() => router.push(item.path)}
                className={`rounded-lg px-3 py-2 text-sm transition ${
                  item.label === "Settings"
                    ? "bg-violet-600/20 text-violet-400"
                    : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}

            <button
              onClick={handleLogout}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 transition hover:border-red-500 hover:text-red-400"
            >
              Logout
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">

        {/* Page heading */}
        <div className="mb-8">
          <p className="mb-2 text-sm font-medium text-violet-400">
            YOUR ACCOUNT
          </p>

          <h1 className="text-3xl font-bold md:text-4xl">
            Account Settings
          </h1>

          <p className="mt-2 text-zinc-400">
            Manage your personal information and account security.
          </p>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-10 text-center text-zinc-400">
            Loading your profile...
          </div>
        ) : !user ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
            <p className="text-red-400">
              {profileError || "Unable to load profile"}
            </p>

            <button
              onClick={loadProfile}
              className="mt-4 rounded-lg bg-zinc-800 px-4 py-2"
            >
              Try Again
            </button>
          </div>
        ) : (
          <>
            <div className="grid gap-6 lg:grid-cols-2">

              {/* Personal Profile */}
              <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 md:p-8">

                <h2 className="text-xl font-semibold">
                  Personal Profile
                </h2>

                <p className="mt-1 text-sm text-zinc-400">
                  Update your personal information.
                </p>

                <div className="my-6 flex items-center gap-4 border-b border-zinc-800 pb-6">

                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-purple-700 text-3xl font-bold shadow-lg shadow-violet-900/30">
                    {getInitials(user.name)}
                  </div>

                  <div className="min-w-0">
                    <h3 className="break-words text-lg font-semibold">
                      {user.name}
                    </h3>

                    <p className="break-all text-sm text-zinc-400">
                      {user.email}
                    </p>

                    <p className="mt-2 text-xs text-violet-400">
                      Member since {formatDate(user.createdAt)}
                    </p>
                  </div>
                </div>

                {profileSuccess && (
                  <div
                    role="status"
                    className="mb-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400"
                  >
                    {profileSuccess}
                  </div>
                )}

                {profileError && (
                  <div
                    role="alert"
                    className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400"
                  >
                    {profileError}
                  </div>
                )}

                <form
                  onSubmit={handleProfileUpdate}
                  className="space-y-5"
                >
                  <div>
                    <label
                      htmlFor="profile-name"
                      className="mb-2 block text-sm font-medium text-zinc-300"
                    >
                      Full Name
                    </label>

                    <input
                      id="profile-name"
                      type="text"
                      value={name}
                      maxLength={100}
                      onChange={(e) => {
                        setName(e.target.value);
                        setProfileSuccess("");
                        setProfileError("");
                      }}
                      placeholder="Enter your full name"
                      autoComplete="name"
                      required
                      disabled={savingProfile}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="profile-email"
                      className="mb-2 block text-sm font-medium text-zinc-300"
                    >
                      Email Address
                    </label>

                    <input
                      id="profile-email"
                      type="email"
                      value={user.email}
                      readOnly
                      className="w-full cursor-default rounded-xl border border-zinc-800 bg-zinc-800/60 px-4 py-3 text-zinc-400 outline-none"
                    />

                    <p className="mt-2 text-xs text-zinc-500">
                      Your registered email address cannot be changed here.
                    </p>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-zinc-300">
                      Account Created
                    </label>

                    <div className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm text-zinc-400">
                      {formatDate(user.createdAt)}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-2">

                    <button
                      type="submit"
                      disabled={
                        savingProfile ||
                        !name.trim() ||
                        name.trim() === user.name
                      }
                      className="rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {savingProfile
                        ? "Saving..."
                        : "Save Changes"}
                    </button>

                    <button
                      type="button"
                      disabled={savingProfile}
                      onClick={() => {
                        setName(user.name);
                        setProfileError("");
                        setProfileSuccess("");
                      }}
                      className="rounded-xl border border-zinc-700 px-6 py-3 text-sm text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-40"
                    >
                      Reset
                    </button>

                  </div>
                </form>
              </section>

              {/* Password Management */}
              <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 md:p-8">

                <h2 className="text-xl font-semibold">
                  Change Password
                </h2>

                <p className="mt-1 text-sm text-zinc-400">
                  Keep your DevFlow account secure.
                </p>

                {/* Session security information */}
                <div className="mt-4 rounded-xl border border-violet-500/20 bg-violet-500/10 p-3 text-xs leading-relaxed text-violet-300">
                  For your security, changing your password will sign
                  you out of all existing sessions. You will need to
                  log in again using your new password.
                </div>

                {passwordError && (
                  <div
                    role="alert"
                    className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400"
                  >
                    {passwordError}
                  </div>
                )}

                <form
                  onSubmit={handlePasswordUpdate}
                  className="mt-6 space-y-5"
                >

                  {(
                    [
                      {
                        key: "currentPassword",
                        label: "Current Password",
                      },
                      {
                        key: "newPassword",
                        label: "New Password",
                      },
                      {
                        key: "confirmPassword",
                        label: "Confirm New Password",
                      },
                    ] as const
                  ).map((field) => (
                    <div key={field.key}>

                      <label
                        htmlFor={field.key}
                        className="mb-2 block text-sm font-medium text-zinc-300"
                      >
                        {field.label}
                      </label>

                      <div className="relative">

                        <input
                          id={field.key}
                          type={
                            visibility[field.key]
                              ? "text"
                              : "password"
                          }
                          value={passwords[field.key]}
                          onChange={(e) => {
                            setPasswords((previous) => ({
                              ...previous,
                              [field.key]: e.target.value,
                            }));

                            setPasswordError("");
                          }}
                          placeholder={`Enter ${field.label.toLowerCase()}`}
                          autoComplete={
                            field.key === "currentPassword"
                              ? "current-password"
                              : "new-password"
                          }
                          required
                          disabled={savingPassword}
                          className={`${inputClass} pr-20`}
                        />

                        <button
                          type="button"
                          aria-label={`${visibility[field.key] ? "Hide" : "Show"} ${field.label.toLowerCase()}`}
                          aria-pressed={visibility[field.key]}
                          onClick={() =>
                            setVisibility((previous) => ({
                              ...previous,
                              [field.key]: !previous[field.key],
                            }))
                          }
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium text-violet-400 hover:text-violet-300"
                        >
                          {visibility[field.key]
                            ? "Hide"
                            : "Show"}
                        </button>

                      </div>

                      {field.key === "newPassword" && (
                        <div className="mt-4">

                          <div className="mb-2 flex justify-between text-xs">
                            <span className="text-zinc-400">
                              Password Strength
                            </span>

                            <span className="font-medium text-zinc-300">
                              {strengthLabel}
                            </span>
                          </div>

                          <div className="grid grid-cols-4 gap-2">
                            {[1, 2, 3, 4].map((level) => (
                              <div
                                key={level}
                                className={`h-1.5 rounded-full transition-colors ${
                                  passwords.newPassword &&
                                  level <= strength
                                    ? strengthColor
                                    : "bg-zinc-700"
                                }`}
                              />
                            ))}
                          </div>

                          <div className="mt-3 space-y-2">
                            {passwordRules.map((rule) => (
                              <div
                                key={rule.label}
                                className={`flex items-center gap-2 text-xs ${
                                  rule.valid
                                    ? "text-emerald-400"
                                    : "text-zinc-500"
                                }`}
                              >
                                <span>
                                  {rule.valid ? "✓" : "○"}
                                </span>

                                {rule.label}
                              </div>
                            ))}
                          </div>

                          <p className="mt-3 text-xs text-zinc-500">
                            Use a long, unique password. The strength
                            indicator is a general guide.
                          </p>

                        </div>
                      )}

                      {field.key === "confirmPassword" &&
                        passwords.confirmPassword && (
                          <p
                            className={`mt-2 text-xs ${
                              passwords.newPassword ===
                              passwords.confirmPassword
                                ? "text-emerald-400"
                                : "text-red-400"
                            }`}
                          >
                            {passwords.newPassword ===
                            passwords.confirmPassword
                              ? "✓ Passwords match"
                              : "Passwords do not match"}
                          </p>
                        )}

                    </div>
                  ))}

                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="w-full rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {savingPassword
                      ? "Updating Password..."
                      : "Update Password"}
                  </button>

                </form>
              </section>
            </div>

            {/* Workspace Statistics */}
            <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-6 md:p-8">

              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">

                <div>
                  <h2 className="text-xl font-semibold">
                    Workspace Statistics
                  </h2>

                  <p className="mt-1 text-sm text-zinc-400">
                    An overview of your accessible workspace.
                  </p>
                </div>

                <button
                  onClick={loadStats}
                  className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
                >
                  Refresh
                </button>

              </div>

              {statsError && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400"
                >
                  {statsError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">

                {[
                  {
                    label: "Total Projects",
                    value: stats?.projects,
                    icon: "📁",
                    path: "/dashboard/projects",
                  },
                  {
                    label: "Total Tasks",
                    value: stats?.tasks,
                    icon: "📋",
                    path: "/dashboard/tasks",
                  },
                  {
                    label: "Total Teams",
                    value: stats?.teams,
                    icon: "👥",
                    path: "/dashboard/team",
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    onClick={() => router.push(item.path)}
                    className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 text-left transition hover:border-violet-500/50"
                  >
                    <span className="text-2xl">
                      {item.icon}
                    </span>

                    <p className="mt-3 text-3xl font-bold text-violet-400">
                      {item.value ?? "—"}
                    </p>

                    <p className="mt-1 text-sm text-zinc-400">
                      {item.label}
                    </p>
                  </button>
                ))}

              </div>
            </section>

            {/* Account Session */}
            <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6">

              <div>
                <h2 className="font-semibold">
                  Account Session
                </h2>

                <p className="mt-1 text-sm text-zinc-400">
                  Sign out of DevFlow on this browser.
                </p>
              </div>

              <button
                onClick={handleLogout}
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-3 text-sm font-medium text-red-400 transition hover:bg-red-500/20"
              >
                Sign Out
              </button>

            </section>
          </>
        )}

        <footer className="mt-10 border-t border-zinc-800 py-6 text-center text-sm text-zinc-500">
          DevFlow — Developer Workspace Management
        </footer>

      </main>
    </div>
  );
}
