"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  LifeBuoy,
  Send,
  CheckCircle2,
  AlertCircle,
  Clock,
  Bug,
  Wallet,
  FileWarning,
  ShieldCheck,
  MessageSquare,
  Mail,
} from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { SupportTicket } from "@/types/domain";

interface SupportTicketCenterProps {
  workspace: "student" | "lecturer";
}

const CATEGORIES: Array<{
  value: SupportTicket["category"];
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "technical_bug", label: "App Bug / Lag", icon: Bug },
  { value: "payment_issue", label: "Mobile Money / Wallet", icon: Wallet },
  { value: "document_access", label: "PDF / Reader Issue", icon: FileWarning },
  { value: "lecturer_verification", label: "Account / Verification", icon: ShieldCheck },
  { value: "general", label: "Other / Feedback", icon: MessageSquare },
];

const PRIORITIES: Array<{ value: SupportTicket["priority"]; label: string }> = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const STATUS_BADGE: Record<SupportTicket["status"], { label: string; className: string }> = {
  open: {
    label: "Open",
    className: "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  },
  in_progress: {
    label: "In Review",
    className: "bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800",
  },
  resolved: {
    label: "Resolved",
    className: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
  closed: {
    label: "Closed",
    className: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  },
};

export function SupportTicketCenter({ workspace }: SupportTicketCenterProps) {
  const [userInfo, setUserInfo] = useState<{
    id: string;
    email: string;
    fullName: string;
  }>({
    id: workspace === "lecturer" ? "user-lecturer-1" : "user-student-1",
    email: "",
    fullName: workspace === "lecturer" ? "Lecturer" : "Student",
  });

  const [category, setCategory] = useState<SupportTicket["category"]>("technical_bug");
  const [priority, setPriority] = useState<SupportTicket["priority"]>("normal");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [relatedEntityId, setRelatedEntityId] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);

  useEffect(() => {
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        setUserInfo({
          id: u.id || (workspace === "lecturer" ? "user-lecturer-1" : "user-student-1"),
          email: u.email || "",
          fullName: u.fullName || (workspace === "lecturer" ? "Lecturer" : "Student"),
        });
      }
    } catch { }
  }, [workspace]);

  const loadTickets = useCallback(async (uid: string) => {
    setLoadingTickets(true);
    try {
      const res = await fetch(`/api/support?userId=${encodeURIComponent(uid)}`);
      if (res.ok) {
        const data = await res.json();
        setTickets(Array.isArray(data.tickets) ? data.tickets : []);
      }
    } catch { }
    finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    loadTickets(userInfo.id);
  }, [userInfo.id, loadTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: userInfo.id,
          userEmail: userInfo.email,
          userName: userInfo.fullName,
          category,
          priority,
          subject: subject.trim(),
          message: message.trim(),
          relatedEntityId: relatedEntityId.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Could not submit your issue. Please try again.");
        return;
      }

      setSuccessMsg(data.message || "Your issue has been submitted to SomaUG Support.");
      setSubject("");
      setMessage("");
      setRelatedEntityId("");
      if (data.ticket) {
        setTickets((prev) => [data.ticket, ...prev]);
      } else {
        await loadTickets(userInfo.id);
      }
    } catch {
      setErrorMsg("Network error submitting your request. Please check your connection.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-sky-600 dark:bg-sky-950 text-white p-5 sm:p-6 shadow-sm border border-sky-500/30">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 border border-white/25 shrink-0">
            <LifeBuoy className="h-6 w-6 text-orange-300" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Support Tickets
            </h1>
            <p className="text-xs sm:text-sm text-sky-100 leading-relaxed">
              Experiencing a frustrating bug, payment delay, or need help in your{" "}
              {workspace === "lecturer" ? "lecturer" : "student"} workspace? Report it directly to the SomaUG team below.
            </p>
          </div>
        </div>
      </div>

      {/* Quick Escalation & Community Channels */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <a
          href={`https://wa.me/256786857587?text=${encodeURIComponent(
            `Hello Educate Support, I am ${userInfo.fullName} (${workspace}) and I need help with: `
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="glass-card rounded-2xl p-4 flex items-center gap-3.5 hover:border-emerald-400/60 transition"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#25D366]/15 text-[#25D366] shrink-0">
            <svg
              viewBox="0 0 32 32"
              className="h-5 w-5 fill-current"
              aria-hidden="true"
            >
              <path d="M16.002 2.667C8.636 2.667 2.667 8.636 2.667 16c0 2.352.616 4.647 1.787 6.671L2.667 29.333l6.832-1.792A13.27 13.27 0 0 0 16.002 29.333C23.368 29.333 29.333 23.364 29.333 16S23.368 2.667 16.002 2.667zm0 24.427c-2.067 0-4.093-.555-5.86-1.604l-.42-.25-4.054 1.063 1.082-3.952-.274-.436A11.055 11.055 0 0 1 4.907 16c0-6.128 4.967-11.093 11.095-11.093S27.093 9.872 27.093 16s-4.963 11.094-11.091 11.094zm6.085-8.308c-.333-.167-1.972-.973-2.277-1.084-.306-.111-.528-.167-.75.167-.223.333-.861 1.084-1.056 1.306-.194.223-.389.25-.722.083-.333-.167-1.407-.519-2.68-1.653-.991-.884-1.66-1.975-1.855-2.309-.194-.333-.021-.513.146-.68.15-.15.333-.389.5-.583.167-.194.223-.333.333-.555.111-.223.056-.417-.028-.583-.083-.167-.75-1.806-1.028-2.473-.27-.65-.546-.562-.75-.572l-.639-.011c-.223 0-.583.083-.889.417-.306.333-1.167 1.139-1.167 2.778s1.195 3.222 1.361 3.445c.167.223 2.352 3.591 5.697 5.035.796.344 1.417.549 1.901.703.799.254 1.526.218 2.101.132.641-.096 1.972-.806 2.25-1.584.278-.778.278-1.445.194-1.584-.083-.139-.306-.222-.639-.389z" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900 dark:text-white">
              WhatsApp Urgent Helpdesk
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              0786857587 &bull; Fast response for urgent MoMo or access issues →
            </div>
          </div>
        </a>

        <a
          href="mailto:support@somaug.ac.ug"
          className="glass-card rounded-2xl p-4 flex items-center gap-3.5 hover:border-sky-400/60 transition"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 shrink-0">
            <Mail className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900 dark:text-white">
              Direct Email Support
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              support@somaug.ac.ug →
            </div>
          </div>
        </a>

        <a
          href="https://chat.whatsapp.com/COl0seb1LtPFnkDlmPZMX0?s=cl&p=a&iam=2"
          target="_blank"
          rel="noopener noreferrer"
          className="glass-card rounded-2xl p-4 flex items-center gap-3.5 hover:border-emerald-400/60 transition"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#25D366]/15 text-[#25D366] shrink-0">
            <svg viewBox="0 0 32 32" className="h-5 w-5 fill-current" aria-hidden="true">
              <path d="M16.002 2.667C8.636 2.667 2.667 8.636 2.667 16c0 2.352.616 4.647 1.787 6.671L2.667 29.333l6.832-1.792A13.27 13.27 0 0 0 16.002 29.333C23.368 29.333 29.333 23.364 29.333 16S23.368 2.667 16.002 2.667zm0 24.427c-2.067 0-4.093-.555-5.86-1.604l-.42-.25-4.054 1.063 1.082-3.952-.274-.436A11.055 11.055 0 0 1 4.907 16c0-6.128 4.967-11.093 11.095-11.093S27.093 9.872 27.093 16s-4.963 11.094-11.091 11.094zm6.085-8.308c-.333-.167-1.972-.973-2.277-1.084-.306-.111-.528-.167-.75.167-.223.333-.861 1.084-1.056 1.306-.194.223-.389.25-.722.083-.333-.167-1.407-.519-2.68-1.653-.991-.884-1.66-1.975-1.855-2.309-.194-.333-.021-.513.146-.68.15-.15.333-.389.5-.583.167-.194.223-.333.333-.555.111-.223.056-.417-.028-.583-.083-.167-.75-1.806-1.028-2.473-.27-.65-.546-.562-.75-.572l-.639-.011c-.223 0-.583.083-.889.417-.306.333-1.167 1.139-1.167 2.778s1.195 3.222 1.361 3.445c.167.223 2.352 3.591 5.697 5.035.796.344 1.417.549 1.901.703.799.254 1.526.218 2.101.132.641-.096 1.972-.806 2.25-1.584.278-.778.278-1.445.194-1.584-.083-.139-.306-.222-.639-.389z" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900 dark:text-white">
              Join SomaUG Community
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Official WhatsApp group for users →
            </div>
          </div>
        </a>
      </div>

      {/* Submission Form */}
      <form onSubmit={handleSubmit} className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-sm font-black text-slate-900 dark:text-white">
            Submit an Issue or Support Request
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Your ticket goes directly to the platform admin queue with your account details attached.
          </p>
        </div>

        {successMsg && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3.5 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="animate-error-shake rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3.5 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Category Pills */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
            What is the issue about?
          </label>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const selected = category === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setCategory(cat.value)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border transition ${
                    selected
                      ? "bg-sky-600 text-white border-sky-600 shadow-xs"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Subject + Urgency */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="support-subject" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Short Summary *
            </label>
            <input
              id="support-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., MTN MoMo prompt did not appear on my phone"
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="support-priority" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Urgency
            </label>
            <select
              id="support-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as SupportTicket["priority"])}
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:border-sky-500"
            >
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Details */}
        <div className="space-y-1.5">
          <label htmlFor="support-message" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
            Describe the Problem *
          </label>
          <textarea
            id="support-message"
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tell us what happened, which page you were on, and what you expected to happen..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
          />
        </div>

        {/* Optional Reference */}
        <div className="space-y-1.5">
          <label htmlFor="support-ref" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
            Transaction Reference or Document Code (Optional)
          </label>
          <input
            id="support-ref"
            type="text"
            value={relatedEntityId}
            onChange={(e) => setRelatedEntityId(e.target.value)}
            placeholder="e.g., DEP-173... or SOM-CSC2101"
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-xs text-slate-900 dark:text-white outline-none focus:border-sky-500 font-mono"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 px-6 py-3 text-xs font-black text-white shadow-xs transition"
        >
          <Send className="h-4 w-4" />
          <span>{submitting ? "Submitting..." : "Submit Issue to Support"}</span>
        </button>
      </form>

      {/* Submitted Tickets History */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">
            My Submitted Tickets
          </h2>
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}
          </span>
        </div>

        {loadingTickets ? (
          <div className="py-6 text-center text-xs text-slate-500">Loading your tickets...</div>
        ) : tickets.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <Clock className="h-6 w-6 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              You have not submitted any support tickets yet.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => {
              const badge = STATUS_BADGE[t.status] || STATUS_BADGE.open;
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-sky-600 dark:text-sky-400">
                        {t.ticketNumber}
                      </span>
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {t.subject}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {t.message}
                  </p>
                  {t.resolutionNotes && (
                    <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-3 py-2 text-[11px] text-emerald-800 dark:text-emerald-300">
                      <strong>Support Note:</strong> {t.resolutionNotes}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400 font-medium">
                    <span className="uppercase">{t.category.replace(/_/g, " ")}</span>
                    <span>•</span>
                    <span className="uppercase">Priority: {t.priority}</span>
                    <span>•</span>
                    <span>{formatDate(t.createdAt)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
