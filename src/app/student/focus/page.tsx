"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Timer,
  ShieldAlert,
  ShieldCheck,
  Play,
  Pause,
  Square,
  RotateCcw,
  PhoneCall,
  BellOff,
  CheckCircle2,
  AlertCircle,
  Smartphone,
} from "lucide-react";
import {
  AndroidDndPermissionStatus,
  CallAllowanceRule,
  FocusSessionRecord,
  computeRemainingMs,
  formatCountdown,
  getAndroidDndPermissionStatus,
  isNativeAndroidBridgeAvailable,
  loadLocalFocusSession,
  openAndroidDndSettings,
  saveLocalFocusSession,
  tryActivateAndroidDnd,
  tryRestoreAndroidDnd,
  validateFocusDuration,
} from "@/lib/focus/focus-mode";

const PRESETS = [
  { label: "25 min", minutes: 25 },
  { label: "45 min", minutes: 45 },
  { label: "1 hour", minutes: 60 },
  { label: "2 hours", minutes: 120 },
];

export default function StudentFocusModePage() {
  const [studentId, setStudentId] = useState<string>("");
  const [nativeAvailable, setNativeAvailable] = useState(false);
  const [permissionStatus, setPermissionStatus] =
    useState<AndroidDndPermissionStatus>("unavailable_on_web");

  // Configuration
  const [selectedPreset, setSelectedPreset] = useState<number | "custom">(25);
  const [customMinutes, setCustomMinutes] = useState<string>("30");
  const [callRule, setCallRule] = useState<CallAllowanceRule>("starred");
  const [allowRepeatCallers, setAllowRepeatCallers] = useState<boolean>(true);
  const [showPermissionExplainer, setShowPermissionExplainer] = useState(false);

  // Active Session State
  const [session, setSession] = useState<FocusSessionRecord | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const refreshCapability = useCallback(() => {
    setNativeAvailable(isNativeAndroidBridgeAvailable());
    setPermissionStatus(getAndroidDndPermissionStatus());
  }, []);

  // Load authenticated student & restore persisted session
  useEffect(() => {
    refreshCapability();
    let uid = "";
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        if (u?.id) uid = u.id;
      }
    } catch { }
    setStudentId(uid);

    if (uid) {
      const local = loadLocalFocusSession(uid);
      if (local && (local.status === "running" || local.status === "paused")) {
        const rem = computeRemainingMs(local);
        if (local.status === "running" && rem <= 0) {
          tryRestoreAndroidDnd();
          const done: FocusSessionRecord = { ...local, status: "completed", systemDndActive: false };
          setSession(done);
          saveLocalFocusSession(done, uid);
          setRemainingMs(0);
        } else {
          setSession(local);
          setRemainingMs(rem);
        }
      }
    }

    // Re-sync with server & Android permission on focus/visibility
    const syncRemote = async () => {
      refreshCapability();
      try {
        const res = await fetch("/api/student/focus", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data?.session && uid) {
            const srv = data.session as FocusSessionRecord;
            if (srv.status === "running" || srv.status === "paused") {
              setSession(srv);
              saveLocalFocusSession(srv, uid);
              setRemainingMs(computeRemainingMs(srv));
            }
          }
        }
      } catch { }
    };

    syncRemote();
    window.addEventListener("focus", refreshCapability);
    document.addEventListener("visibilitychange", refreshCapability);
    return () => {
      window.removeEventListener("focus", refreshCapability);
      document.removeEventListener("visibilitychange", refreshCapability);
    };
  }, [refreshCapability]);

  // Reliable wall-clock countdown ticker + auto-completion
  useEffect(() => {
    if (!session || session.status !== "running") return;

    const tick = () => {
      const rem = computeRemainingMs(session);
      setRemainingMs(rem);
      if (rem <= 0) {
        if (session.systemDndActive) {
          tryRestoreAndroidDnd();
        }
        const completed: FocusSessionRecord = {
          ...session,
          status: "completed",
          pausedRemainingMs: null,
          systemDndActive: false,
        };
        setSession(completed);
        if (studentId) saveLocalFocusSession(completed, studentId);
        fetch("/api/student/focus", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "complete" }),
        }).catch(() => { });
      }
    };

    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [session, studentId]);

  const effectiveDurationMinutes =
    selectedPreset === "custom" ? Number(customMinutes) : selectedPreset;

  const handleStartSession = async () => {
    setErrorMsg(null);
    setStatusNotice(null);

    if (session && (session.status === "running" || session.status === "paused")) {
      setErrorMsg("A Focus Mode session is already active. End or resume it first.");
      return;
    }

    const check = validateFocusDuration(effectiveDurationMinutes);
    if (!check.valid) {
      setErrorMsg(check.error || "Invalid duration.");
      return;
    }

    setBusy(true);
    let systemDndConfirmed = false;
    if (nativeAvailable && permissionStatus === "granted") {
      systemDndConfirmed = tryActivateAndroidDnd(callRule, allowRepeatCallers);
      if (!systemDndConfirmed) {
        setStatusNotice(
          "Android did not confirm Do Not Disturb activation. Timer started without system-wide notification silencing."
        );
      }
    }

    try {
      const res = await fetch("/api/student/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          durationMinutes: effectiveDurationMinutes,
          callRule,
          allowRepeatCallers,
          systemDndActive: systemDndConfirmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.session) {
        setSession(data.session);
        if (studentId) saveLocalFocusSession(data.session, studentId);
        setErrorMsg(data.error || "A session is already active.");
        return;
      }
      if (!res.ok || !data.success) {
        if (systemDndConfirmed) tryRestoreAndroidDnd();
        setErrorMsg(data.error || "Could not start Focus Mode session.");
        return;
      }

      const created = data.session as FocusSessionRecord;
      setSession(created);
      setRemainingMs(computeRemainingMs(created));
      if (studentId) saveLocalFocusSession(created, studentId);
    } catch {
      if (systemDndConfirmed) tryRestoreAndroidDnd();
      setErrorMsg("Network error starting Focus Mode. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handlePause = async () => {
    if (!session || session.status !== "running") return;
    setBusy(true);
    if (session.systemDndActive) {
      tryRestoreAndroidDnd();
    }
    const rem = computeRemainingMs(session);
    const updated: FocusSessionRecord = {
      ...session,
      status: "paused",
      pausedRemainingMs: rem,
      systemDndActive: false,
    };
    setSession(updated);
    setRemainingMs(rem);
    if (studentId) saveLocalFocusSession(updated, studentId);

    try {
      await fetch("/api/student/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pause", systemDndActive: false }),
      });
    } catch { }
    setBusy(false);
  };

  const handleResume = async () => {
    if (!session || session.status !== "paused") return;
    setBusy(true);
    let systemDndConfirmed = false;
    if (nativeAvailable && permissionStatus === "granted") {
      systemDndConfirmed = tryActivateAndroidDnd(session.callRule, session.allowRepeatCallers);
    }
    const rem = Math.max(0, session.pausedRemainingMs ?? 0);
    const updated: FocusSessionRecord = {
      ...session,
      status: rem > 0 ? "running" : "completed",
      endsAtMs: Date.now() + rem,
      pausedRemainingMs: null,
      systemDndActive: systemDndConfirmed,
    };
    setSession(updated);
    if (studentId) saveLocalFocusSession(updated, studentId);

    try {
      await fetch("/api/student/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resume", systemDndActive: systemDndConfirmed }),
      });
    } catch { }
    setBusy(false);
  };

  const handleEndSession = async () => {
    if (!session) return;
    setBusy(true);
    if (session.systemDndActive) {
      tryRestoreAndroidDnd();
    }
    const ended: FocusSessionRecord = {
      ...session,
      status: "cancelled",
      pausedRemainingMs: null,
      systemDndActive: false,
    };
    setSession(ended);
    setRemainingMs(0);
    if (studentId) saveLocalFocusSession(null, studentId);

    try {
      await fetch("/api/student/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
    } catch { }
    setStatusNotice("Focus session ended and previous notification settings restored.");
    setBusy(false);
  };

  const isActive = session?.status === "running" || session?.status === "paused";

  return (
    <div className="container mx-auto max-w-4xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-sky-700 dark:bg-sky-900 text-white p-6 shadow-sky-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-300">
            <Timer className="h-4 w-4" aria-hidden="true" />
            <span>Study Focus Mode</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">
            Distraction-Free Study Session
          </h1>
          <p className="text-xs text-sky-100 max-w-xl leading-relaxed">
            Set a study timer and manage Android Do Not Disturb call exceptions when running inside the native Android app.
          </p>
        </div>

        <div className="shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ${
              session?.status === "running" && session.systemDndActive
                ? "bg-emerald-500 text-white"
                : session?.status === "running"
                  ? "bg-orange-600 text-white"
                  : "bg-white/15 text-white border border-white/25"
            }`}
          >
            {session?.status === "running" && session.systemDndActive ? (
              <>
                <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>System DND Active</span>
              </>
            ) : session?.status === "running" ? (
              <>
                <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Study Timer Active</span>
              </>
            ) : (
              <span>Ready</span>
            )}
          </span>
        </div>
      </div>

      {/* Honest Platform Capability & Permission Status */}
      {!nativeAvailable ? (
        <div
          role="status"
          className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 sm:p-5 flex items-start gap-3 text-xs text-amber-950 dark:text-amber-200"
        >
          <Smartphone className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-black text-sm">
              Web / PWA Mode — System-Wide Notification Control Unavailable
            </p>
            <p className="leading-relaxed">
              Web browsers and PWAs cannot block notifications from other apps (WhatsApp, Instagram, Facebook, or TikTok). Your study timer still works reliably here; for automatic Do Not Disturb control, install the native SomaUG Android wrapper and grant Notification Policy Access.
            </p>
          </div>
        </div>
      ) : permissionStatus !== "granted" ? (
        <div className="rounded-2xl border border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40 p-4 sm:p-5 space-y-3 text-xs text-orange-950 dark:text-orange-200">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-black text-sm">Android Notification Policy Permission Required</p>
              <p className="leading-relaxed">
                To silence distracting app notifications during Focus Mode while keeping your chosen emergency calls and alarms active, Android requires explicit Do Not Disturb access. SomaUG never reads or stores your private notifications.
              </p>
            </div>
          </div>

          {!showPermissionExplainer ? (
            <button
              type="button"
              onClick={() => setShowPermissionExplainer(true)}
              className="rounded-xl bg-orange-700 hover:bg-orange-800 px-4 py-2 text-xs font-bold text-white shadow-orange-soft transition"
            >
              Grant Do Not Disturb Access
            </button>
          ) : (
            <div className="rounded-xl bg-white/80 dark:bg-slate-900/80 border border-orange-200 dark:border-orange-800 p-3 space-y-2">
              <p className="font-semibold">
                Next step: Android Settings will open. Find <strong>SomaUG Academic</strong> and enable <strong>Do Not Disturb access</strong>, then return here.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openAndroidDndSettings()}
                  className="rounded-xl bg-sky-700 hover:bg-sky-800 px-4 py-2 text-xs font-bold text-white transition"
                >
                  Open Android Settings
                </button>
                <button
                  type="button"
                  onClick={refreshCapability}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Re-check Permission
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-4 flex items-center gap-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span>Android Do Not Disturb permission granted. System notification silencing is ready.</span>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-2xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-4 text-xs font-bold text-red-800 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusNotice && (
        <div role="status" className="rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 p-4 text-xs font-semibold text-sky-900 dark:text-sky-200">
          {statusNotice}
        </div>
      )}

      {/* Session Completed Feedback */}
      {session?.status === "completed" && (
        <div role="status" className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                Focus Session Complete ({session.durationMinutes} minutes)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Great work. Any active Do Not Disturb policy has been restored.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSession(null);
              if (studentId) saveLocalFocusSession(null, studentId);
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-700 hover:bg-sky-800 px-4 py-2 text-xs font-bold text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Session</span>
          </button>
        </div>
      )}

      {/* Active Countdown Card */}
      {isActive && session ? (
        <div className="rounded-3xl glass-card p-6 sm:p-8 text-center space-y-6">
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
              {session.status === "paused" ? "Session Paused" : "Focus Session In Progress"}
            </span>
            <div className="text-5xl sm:text-6xl font-black font-mono text-slate-900 dark:text-white tracking-tight">
              {formatCountdown(remainingMs)}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {session.systemDndActive
                ? "Android Do Not Disturb is active — distracting app alerts silenced."
                : "Timer running — system-wide app notification blocking is inactive on web/without Android permission."}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {session.status === "running" ? (
              <button
                type="button"
                disabled={busy}
                onClick={handlePause}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-sky-700 hover:bg-sky-800 px-5 py-2.5 text-xs font-bold text-white shadow-sky-soft transition"
              >
                <Pause className="h-4 w-4" aria-hidden="true" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleResume}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-sky-700 hover:bg-sky-800 px-5 py-2.5 text-xs font-bold text-white shadow-sky-soft transition"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Resume</span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleEndSession}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-red-600 hover:bg-red-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
              <span>End Focus Session</span>
            </button>
          </div>
        </div>
      ) : (
        /* Setup Form */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-3xl glass-card p-6 space-y-5">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              1. Choose Study Duration
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {PRESETS.map((p) => (
                <button
                  key={p.minutes}
                  type="button"
                  onClick={() => setSelectedPreset(p.minutes)}
                  aria-pressed={selectedPreset === p.minutes}
                  className={`py-3 px-4 rounded-xl text-xs font-bold border transition ${
                    selectedPreset === p.minutes
                      ? "bg-sky-700 text-white border-sky-700 shadow-sky-soft"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400"
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelectedPreset("custom")}
                aria-pressed={selectedPreset === "custom"}
                className={`py-3 px-4 rounded-xl text-xs font-bold border transition ${
                  selectedPreset === "custom"
                    ? "bg-sky-700 text-white border-sky-700 shadow-sky-soft"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400"
                }`}
              >
                Custom
              </button>
            </div>

            {selectedPreset === "custom" && (
              <div>
                <label htmlFor="focus-custom-minutes" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Custom Duration (1 – 480 minutes)
                </label>
                <input
                  id="focus-custom-minutes"
                  type="number"
                  min={1}
                  max={480}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  className="w-full sm:w-48 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-sky-500"
                />
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>2. Allowed Calls &amp; Interruptions (Android DND)</span>
              </h2>

              <div>
                <label htmlFor="focus-call-rule" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Allow incoming calls from
                </label>
                <select
                  id="focus-call-rule"
                  value={callRule}
                  onChange={(e) => setCallRule(e.target.value as CallAllowanceRule)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-sky-500"
                >
                  <option value="starred">Starred / Favourite Contacts Only</option>
                  <option value="contacts">Saved Contacts</option>
                  <option value="everyone">Everyone</option>
                  <option value="none">Silence All Calls</option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowRepeatCallers}
                  onChange={(e) => setAllowRepeatCallers(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <span>Allow repeat callers (if the same person calls twice within 15 minutes)</span>
              </label>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleStartSession}
              className="w-full inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-orange-700 hover:bg-orange-800 disabled:opacity-50 px-6 py-3 text-sm font-bold text-white shadow-orange-soft transition"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>{busy ? "Starting..." : "Start Focus Session"}</span>
            </button>
          </div>

          <div className="lg:col-span-5 rounded-3xl glass-card p-6 space-y-4">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              What Happens During Focus Mode
            </h2>
            <ul className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <li className="flex items-start gap-2">
                <BellOff className="h-4 w-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Silenced (on Android with permission):</strong> Social, chat, and promotional app notifications are held by Android Do Not Disturb.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <PhoneCall className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Still Allowed:</strong> Alarms, emergency alerts, and calls matching your selected rule above.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Private &amp; Safe:</strong> SomaUG never reads your notifications and restores your previous DND settings when the session ends.
                </span>
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
