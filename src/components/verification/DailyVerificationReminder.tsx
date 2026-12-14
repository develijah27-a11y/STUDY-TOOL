"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, ArrowRight, X, Clock } from "lucide-react";

interface DailyVerificationReminderProps {
  workspace: "student" | "lecturer";
  userId: string;
  verificationStatus?: string;
}

export function DailyVerificationReminder({
  workspace,
  userId,
  verificationStatus,
}: DailyVerificationReminderProps) {
  const pathname = usePathname() || "";
  const [open, setOpen] = useState(false);

  const verifyPath =
    workspace === "lecturer"
      ? "/lecturer/dashboard?tab=profile&section=verification"
      : "/student/profile?tab=verification";
  const storageKey = `somaug_daily_verify_reminder_${workspace}_${userId || "default"}`;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!userId || userId === "student" || userId === "lecturer") return;

    // Do not show if already verified or already on the verification page
    if (verificationStatus === "verified" || verificationStatus === "approved") {
      setOpen(false);
      return;
    }
    if (pathname.startsWith("/student/verify") || pathname.startsWith("/lecturer/verify") || pathname.startsWith("/student/profile")) {
      setOpen(false);
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const lastShownDate = localStorage.getItem(storageKey);
    if (lastShownDate === today) {
      return;
    }

    const timer = setTimeout(() => {
      setOpen(true);
    }, 900);

    return () => clearTimeout(timer);
  }, [userId, verificationStatus, pathname, verifyPath, storageKey]);

  const markShownToday = () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      localStorage.setItem(storageKey, today);
    } catch { }
    setOpen(false);
  };

  if (!open) return null;

  const isPending = verificationStatus === "pending_verification";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-verification-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl liquid-glass-modal animate-liquid-enter p-6 space-y-4 relative">
        <button
          type="button"
          onClick={markShownToday}
          className="absolute top-2.5 right-2.5 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-500 hover:text-slate-700 dark:text-slate-300 dark:hover:text-slate-100 rounded-xl"
          aria-label="Close reminder"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-start gap-3 pr-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 shrink-0">
            {isPending ? <Clock className="h-5 w-5" aria-hidden="true" /> : <ShieldCheck className="h-5 w-5" aria-hidden="true" />}
          </div>
          <div className="space-y-1">
            <h2 id="daily-verification-title" className="text-base font-black text-slate-900 dark:text-white leading-snug">
              Verify Your Account
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {isPending
                ? "Your verification is currently under review."
                : "Please verify your account to unlock full access."}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <Link
            href={verifyPath}
            onClick={markShownToday}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition"
          >
            <span>{isPending ? "View Status" : "Verify Now"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={markShownToday}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
