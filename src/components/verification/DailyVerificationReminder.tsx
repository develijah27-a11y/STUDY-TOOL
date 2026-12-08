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

  const verifyPath = workspace === "lecturer" ? "/lecturer/verify" : "/student/verify";
  const storageKey = `somaug_daily_verify_reminder_${workspace}_${userId || "default"}`;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!userId || userId === "student" || userId === "lecturer") return;

    // Do not show if already verified or already on the verification page
    if (verificationStatus === "verified" || verificationStatus === "approved") {
      setOpen(false);
      return;
    }
    if (pathname.startsWith(verifyPath)) {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl liquid-glass-modal animate-liquid-enter p-6 space-y-4 relative">
        <button
          type="button"
          onClick={markShownToday}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          aria-label="Close reminder"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-start gap-3 pr-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 shrink-0">
            {isPending ? <Clock className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
          </div>
          <div className="space-y-1">
            <span className="inline-block text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Daily Account Verification Reminder
            </span>
            <h2 className="text-base font-black text-slate-900 dark:text-white leading-snug">
              {workspace === "lecturer"
                ? "Verify Your Lecturer Account"
                : "Verify Your Student Account"}
            </h2>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {workspace === "lecturer"
            ? isPending
              ? "Your lecturer verification is currently under review. You can review or update your University, Faculty, Department, Academic Position, Subjects Taught, and Staff ID / Appointment Letter at any time."
              : "Please complete your academic verification by submitting your University, Faculty/School, Department, Academic Position, Subjects Taught, and Staff ID Card or Appointment Letter."
            : isPending
              ? "Your student verification is currently under review. You can review or update your University, Faculty, Department, Course, Year of Study, Registration Number, and Student ID Card if needed."
              : "Please verify your university enrollment by providing your University, Faculty/School, Department, Course/Programme, Year of Study, Registration Number, and Student ID Card or Admission Letter."}
        </p>

        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <Link
            href={verifyPath}
            onClick={markShownToday}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition"
          >
            <span>{isPending ? "View Verification Status" : "Complete Verification"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={markShownToday}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            Remind Me Tomorrow
          </button>
        </div>
      </div>
    </div>
  );
}
