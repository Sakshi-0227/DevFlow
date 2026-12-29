"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function Home() {
  const router = useRouter();
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const endpoint = isLogin ? "login" : "register";

      const response = await fetch(
        `${API_URL}/api/auth/${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(
            isLogin
              ? { email, password }
              : { name, email, password }
          ),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Authentication failed");
      }

      if (isLogin) {
        const token = data.token || data.access_token;

        if (!token) {
          throw new Error("Login token not received");
        }

        localStorage.setItem("devflow_token", token);
router.replace("/dashboard");
      } else {
        setSuccess("Account created! You can now log in.");
        setIsLogin(true);
        setPassword("");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#09090b] text-white flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">

        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold tracking-tight">
            Dev<span className="text-violet-500">Flow</span>
          </h1>

          <p className="text-zinc-400 mt-3">
            Build together. Ship better.
          </p>
        </div>

        <div className="bg-[#111113] border border-zinc-800 rounded-2xl p-8 shadow-2xl">

          <h2 className="text-2xl font-semibold">
            {isLogin ? "Welcome back" : "Create your account"}
          </h2>

          <p className="text-zinc-400 text-sm mt-2 mb-6">
            {isLogin
              ? "Sign in to your developer workspace."
              : "Start your journey with DevFlow."}
          </p>

          <div className="flex bg-zinc-900 rounded-lg p-1 mb-6">
            <button
              type="button"
              onClick={() => {
                setIsLogin(true);
                setError("");
                setSuccess("");
              }}
              className={`w-1/2 py-2 rounded-md ${
                isLogin ? "bg-violet-600" : "text-zinc-400"
              }`}
            >
              Login
            </button>

            <button
              type="button"
              onClick={() => {
                setIsLogin(false);
                setError("");
                setSuccess("");
              }}
              className={`w-1/2 py-2 rounded-md ${
                !isLogin ? "bg-violet-600" : "text-zinc-400"
              }`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">

            {!isLogin && (
              <div>
                <label className="text-sm text-zinc-300">
                  Full Name
                </label>

                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  required
                  className="w-full mt-2 bg-zinc-900 border border-zinc-800 rounded-lg p-3 outline-none focus:border-violet-500"
                />
              </div>
            )}

            <div>
              <label className="text-sm text-zinc-300">
                Email Address
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full mt-2 bg-zinc-900 border border-zinc-800 rounded-lg p-3 outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="text-sm text-zinc-300">
                Password
              </label>

              <div className="relative mt-2">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg p-3 pr-16 outline-none focus:border-violet-500"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-sm text-violet-400"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <div className="bg-red-950 text-red-400 p-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            {success && (
              <div className="bg-green-950 text-green-400 p-3 rounded-lg text-sm">
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-violet-600 hover:bg-violet-700 rounded-lg py-3 font-semibold transition disabled:opacity-50"
            >
              {loading
                ? "Please wait..."
                : isLogin
                ? "Sign In"
                : "Create Account"}
            </button>

          </form>
        </div>

        <p className="text-center text-zinc-600 text-xs mt-6">
          DevFlow — Your developer workspace
        </p>

      </div>
    </main>
  );
}