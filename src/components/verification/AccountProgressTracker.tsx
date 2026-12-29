"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Clock, AlertCircle, ArrowRight } from "lucide-react";

export type NormalizedVerificationState =
  | "not_submitted"
  | "under_review"
  | "verified"
  | "rejected"
  | "action_required";

export function normalizeVerificationState(raw?: string): NormalizedVerificationState {
  switch (raw) {
    case "verified":
    case "approved":
      return "verified";
    case "pending_verification":
    case "under_review":
    case "submitted":
      return "under_review";
    case "rejected":
      return "rejected";
    case "action_required":
    case "suspended":
      return "action_required";
    default:
      return "not_submitted";
  }
}

export function getVerificationBadgeLabel(state: NormalizedVerificationState): string {
  switch (state) {
    case "verified":
      return "Verified";
    case "under_review":
      return "Under review";
    case "rejected":
      return "Rejected";
    case "action_required":
      return "Action required";
    default:
      return "Not submitted";
  }
}

interface AccountProgressTrackerProps {
  role: "student" | "lecturer";
  profileCompleted: boolean;
  verificationStatus?: string;
  continueHref: string;
  onContinueClick?: () => void;
}

export function AccountProgressTracker({
  role,
  profileCompleted,
  verificationStatus,
  continueHref,
  onContinueClick,
}: AccountProgressTrackerProps) {
  const norm = normalizeVerificationState(verificationStatus);
  const isVerified = norm === "verified";
  const isSubmittedOrBetter = norm === "under_review" || isVerified;

  const stages = [
    {
      id: "created",
      label: "Account created",
      done: true,
      pendingLabel: "Registered",
    },
    {
      id: "profile",
      label: "Profile completed",
      done: profileCompleted,
      pendingLabel: role === "lecturer" ? "Add institution & courses" : "Add programme & year",
    },
    {
      id: "verification",
      label: "Account verification",
      done: isVerified,
      inProgress: norm === "under_review",
      attention: norm === "rejected" || norm === "action_required",
      pendingLabel: getVerificationBadgeLabel(norm),
    },
    {
      id: "activated",
      label: "Account activated",
      done: isVerified,
      pendingLabel: isVerified ? "Active" : "Awaiting verification",
    },
  ];

  const completedCount =
    1 + (profileCompleted ? 1 : 0) + (isVerified ? 2 : isSubmittedOrBetter ? 1 : 0);
  const percent = Math.round((completedCount / 4) * 100);

  if (isVerified && profileCompleted) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-400">
              Account Activation Progress
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                norm === "verified"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : norm === "under_review"
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    : norm === "rejected" || norm === "action_required"
                      ? "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300"
                      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {getVerificationBadgeLabel(norm)}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {percent}% complete &bull;{" "}
            {role === "lecturer"
              ? "Complete your profile and verification to publish live materials."
              : "Complete your academic profile and student verification."}
          </p>
        </div>

        {onContinueClick ? (
          <button
            type="button"
            onClick={onContinueClick}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 px-3.5 py-2 text-xs font-bold text-white transition shadow-xs"
          >
            <span>Continue Setup</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <Link
            href={continueHref}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 px-3.5 py-2 text-xs font-bold text-white transition shadow-xs"
          >
            <span>Continue Setup</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {/* Progress Bar */}
      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#0B192C] via-sky-600 to-orange-500 transition-all duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>

      {/* 4 Stages */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {stages.map((s, idx) => (
          <div
            key={s.id}
            className={`rounded-xl border px-3 py-2.5 flex items-start gap-2 ${
              s.done
                ? "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20"
                : s.attention
                  ? "border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20"
                  : s.inProgress
                    ? "border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20"
                    : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30"
            }`}
          >
            {s.done ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : s.attention ? (
              <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            ) : s.inProgress ? (
              <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <Circle className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight">
                {idx + 1}. {s.label}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {s.done ? "Completed" : s.pendingLabel}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
