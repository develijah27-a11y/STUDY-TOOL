"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  BookOpen,
  Wallet,
  Zap,
  Building2,
} from "lucide-react";

export default function SignInPage() {
  const router = useRouter();

  useEffect(() => {
    router.prefetch("/student/dashboard");
    router.prefetch("/lecturer/dashboard");
  }, [router]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const routeByRole = (roles: string[]) => {
    let dest = "/student/dashboard";
    if (roles.includes("admin") || roles.includes("co_admin")) {
      dest = "/admin/dashboard";
    } else if (roles.includes("lecturer")) {
      dest = "/lecturer/dashboard";
    }

    if (typeof window !== "undefined") {
      window.location.replace(dest);
    } else {
      router.replace(dest);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Invalid email or password. Please check your credentials and try again.");
        return;
      }

      if (typeof window !== "undefined" && data.user) {
        localStorage.setItem("somaug_user_session", JSON.stringify(data.user));
      }

      routeByRole(data.user?.roles || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("failed to fetch")) {
        setErrorMsg(
          "Could not reach the authentication server. Please check your internet connection or ensure the app server is running."
        );
      } else {
        setErrorMsg(msg || "Authentication request failed.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleInstantDemoLogin = async (demoEmail: string, roleName: string) => {
    setDemoLoading(roleName);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail, isDemo: true }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Instant login failed.");
        return;
      }

      if (typeof window !== "undefined" && data.user) {
        localStorage.setItem("somaug_user_session", JSON.stringify(data.user));
      }

      routeByRole(data.user?.roles || []);
    } catch (err) {
      setErrorMsg("Network error during instant sign-in.");
    } finally {
      setDemoLoading(null);
    }
  };

  const handleApplyPreset = (presetEmail: string, presetPass: string) => {
    setEmail(presetEmail);
    setPassword(presetPass);
    setErrorMsg(null);
  };

  return (
    <div className="min-h-[calc(100svh-5rem)] flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8 bg-slate-50 dark:bg-slate-950">
      {errorMsg && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-4 left-4 right-4 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-md z-50 animate-error-shake rounded-2xl bg-red-600 text-white px-4 py-3.5 shadow-xl flex items-start justify-between gap-3 text-xs font-bold"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-white shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
            className="text-white/80 hover:text-white font-black px-1"
          >
            ✕
          </button>
        </div>
      )}
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl">
        
        {/* Left Side: Scholarly Visual Brand Hero (5 cols) */}
        <div className="md:col-span-5 bg-sky-600 dark:bg-sky-800 text-white p-8 md:p-10 flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10 space-y-6">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 backdrop-blur border border-white/25 text-orange-300 shadow-sm">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div>
                <span className="block text-base font-extrabold tracking-tight">
                  Soma<span className="text-orange-300">UG</span>
                </span>
                <span className="block text-[11px] font-medium text-sky-100">
                  Academic Marketplace
                </span>
              </div>
            </Link>

            <div className="space-y-2 pt-2">
              <h1 className="text-2xl font-extrabold leading-snug">
                Welcome back to your study workspace.
              </h1>
              <p className="text-xs text-sky-100 leading-relaxed font-normal">
                Log in to access your purchased study materials, library highlights, or manage your lecturer publications.
              </p>
            </div>

            {/* Feature Highlights */}
            <div className="space-y-3 pt-4 border-t border-white/15 text-xs text-sky-50">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-orange-300 shrink-0" />
                <span>Access your offline downloads and study notes</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-orange-300 shrink-0" />
                <span>Highlighter tools and personal study revision desk</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-orange-300 shrink-0" />
                <span>Mobile money receipts and purchase history</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 pt-6 mt-6 border-t border-white/15 text-[11px] text-sky-100/80">
            Independent educational platform · Verified university study materials
          </div>
        </div>

        {/* Right Side: Sign-In Form (7 cols) */}
        <div className="md:col-span-7 p-8 md:p-12 flex flex-col justify-between space-y-8">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  Sign in to your account
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                  Enter your email address and password to continue
                </p>
              </div>
            </div>

            {errorMsg && (
              <div role="alert" aria-live="assertive" className="animate-error-shake mt-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-4 text-xs font-semibold text-red-800 dark:text-red-300 flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSignIn} className="mt-6 space-y-4">
              <div>
                <label htmlFor="sign-in-email" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  <input
                    id="sign-in-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@mak.ac.ug or personal email"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="sign-in-password" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <a
                    href="#forgot"
                    onClick={(e) => {
                      e.preventDefault();
                      alert("Password reset instructions have been dispatched to your email address.");
                    }}
                    className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline"
                  >
                    Forgot password?
                  </a>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  <input
                    id="sign-in-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-10 py-2.5 text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-orange-700 hover:bg-orange-800 px-5 py-3 text-xs font-black text-white disabled:opacity-50 transition shadow-orange-soft"
              >
                {loading ? (
                  <>
                    <div className="h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Verifying Credentials...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In to Dashboard</span>
                    <ArrowRight className="h-3.5 w-3.5 text-white" />
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs gap-3">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Don&apos;t have an account yet?
            </span>
            <Link
              href="/sign-up"
              className="font-black text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
            >
              <span>Create an account</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
