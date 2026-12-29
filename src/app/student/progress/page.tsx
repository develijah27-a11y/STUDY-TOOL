"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, BookOpen, Highlighter, HardDrive, ArrowRight } from "lucide-react";
import { offlineStorage, StudyAnnotation } from "@/lib/offline/offline-storage";

interface EntitlementProgress {
  id: string;
  documentId: string;
  title: string;
  subjectName: string;
  pageCount: number;
  lastReadPage: number;
}

export default function RevisionProgressPage() {
  const [entitlements, setEntitlements] = useState<EntitlementProgress[]>([]);
  const [annotations, setAnnotations] = useState<StudyAnnotation[]>([]);
  const [offlineCount, setOfflineCount] = useState(0);
  const [quizAttemptsCount, setQuizAttemptsCount] = useState(0);
  const [avgQuizScore, setAvgQuizScore] = useState<number | null>(null);
  const [mockExamsCompleted, setMockExamsCompleted] = useState(0);
  const [avgMockScore, setAvgMockScore] = useState<number | null>(null);
  const [flashcardsReviewedCount, setFlashcardsReviewedCount] = useState(0);
  const [cardsNeedingRevision, setCardsNeedingRevision] = useState(0);
  const [weakTopics, setWeakTopics] = useState<Array<{ topic: string; accuracyPercent: number; isWeak: boolean; attempts: number }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let userId = "";
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        userId = u.id || "";
      }
    } catch { }

    async function loadProgress() {
      try {
        const [annots, offlineDocs] = await Promise.all([
          offlineStorage.getAllAnnotations(userId || undefined).catch(() => []),
          offlineStorage.getAllOfflineMaterials(userId || undefined).catch(() => []),
        ]);
        setAnnotations(annots);
        setOfflineCount(offlineDocs.length);

        if (userId) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          const [dashRes, learnRes] = await Promise.all([
            fetch(`/api/student/dashboard?studentId=${encodeURIComponent(userId)}`, {
              signal: controller.signal,
            }).catch(() => null),
            fetch("/api/student/learning", { signal: controller.signal }).catch(() => null),
          ]);
          clearTimeout(timer);
          if (dashRes && dashRes.ok) {
            const data = await dashRes.json();
            if (Array.isArray(data.entitlements)) {
              setEntitlements(data.entitlements);
            }
          }
          if (learnRes && learnRes.ok) {
            const learnData = await learnRes.json();
            if (Array.isArray(learnData.quizAttempts)) {
              setQuizAttemptsCount(learnData.quizAttempts.length);
              if (learnData.quizAttempts.length > 0) {
                const avg = Math.round(
                  learnData.quizAttempts.reduce((s: number, a: { scorePercent?: number }) => s + (a.scorePercent || 0), 0) /
                    learnData.quizAttempts.length
                );
                setAvgQuizScore(avg);
              }
            }
            if (Array.isArray(learnData.mockExams)) {
              const submitted = learnData.mockExams.filter((e: { status: string }) => e.status === "submitted");
              setMockExamsCompleted(submitted.length);
              if (submitted.length > 0) {
                const avgM = Math.round(
                  submitted.reduce((s: number, e: { scorePercent?: number }) => s + (e.scorePercent || 0), 0) /
                    submitted.length
                );
                setAvgMockScore(avgM);
              }
            }
            if (Array.isArray(learnData.flashcards)) {
              setFlashcardsReviewedCount(
                learnData.flashcards.reduce((sum: number, c: { reviewCount?: number }) => sum + (c.reviewCount || 0), 0)
              );
              setCardsNeedingRevision(
                learnData.flashcards.filter((c: { masteryStatus?: string }) => c.masteryStatus === "need_revision").length
              );
            }
            if (Array.isArray(learnData.weakTopics)) {
              setWeakTopics(learnData.weakTopics);
            }
          }
        }
      } catch {
        // Keep page responsive on slow/offline network
      } finally {
        setLoading(false);
      }
    }

    loadProgress();
  }, []);

  const totalPages = entitlements.reduce((sum, e) => sum + Math.max(1, e.pageCount || 1), 0);
  const totalRead = entitlements.reduce(
    (sum, e) => sum + Math.min(e.pageCount || 1, e.lastReadPage || 0),
    0
  );
  const overallPct = totalPages > 0 ? Math.round((totalRead / totalPages) * 100) : 0;

  return (
    <div className="container mx-auto max-w-4xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Revision Progress
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Pages read, highlights, and revision notes recorded across your study materials.
          </p>
        </div>
        <Link
          href="/student/revision"
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-700 hover:bg-sky-800 px-4 py-2 text-xs font-bold text-white shadow-sky-soft transition self-start sm:self-auto"
        >
          <Highlighter className="h-4 w-4" aria-hidden="true" />
          <span>Open Revision Notes</span>
        </Link>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <Link href="/student/library" className="rounded-2xl glass-card p-4 space-y-1 hover:border-sky-400 transition block">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Reading Completion</span>
            <BarChart3 className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{overallPct}%</div>
          <p className="text-[11px] text-slate-500">{totalRead} pages read</p>
        </Link>

        <Link href="/student/revision" className="rounded-2xl glass-card p-4 space-y-1 hover:border-sky-400 transition block">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Quiz Performance</span>
            <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {avgQuizScore !== null ? `${avgQuizScore}%` : "—"}
          </div>
          <p className="text-[11px] text-slate-500">{quizAttemptsCount} quiz attempt{quizAttemptsCount === 1 ? "" : "s"}</p>
        </Link>

        <Link href="/student/revision" className="rounded-2xl glass-card p-4 space-y-1 hover:border-sky-400 transition block">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Mock Exams</span>
            <Highlighter className="h-4 w-4 text-orange-600 dark:text-orange-400" aria-hidden="true" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {avgMockScore !== null ? `${avgMockScore}%` : "—"}
          </div>
          <p className="text-[11px] text-slate-500">{mockExamsCompleted} completed</p>
        </Link>

        <Link href="/student/revision" className="rounded-2xl glass-card p-4 space-y-1 hover:border-sky-400 transition block">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Flashcards &amp; Notes</span>
            <HardDrive className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{flashcardsReviewedCount}</div>
          <p className="text-[11px] text-slate-500">
            {cardsNeedingRevision} need revision • {annotations.length} notes • {offlineCount} offline
          </p>
        </Link>
      </div>

      {/* Topic Strengths & Weaknesses */}
      {weakTopics.length > 0 && (
        <div className="rounded-2xl glass-card p-5 space-y-3">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">Topic Strengths &amp; Weaknesses</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {weakTopics.map((wt) => (
              <Link
                key={wt.topic}
                href="/student/revision"
                className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between hover:border-sky-400 border border-transparent transition"
              >
                <span className="font-bold text-slate-800 dark:text-slate-200">{wt.topic}</span>
                <span className={`font-mono font-bold ${wt.isWeak ? "text-rose-600" : "text-emerald-600"}`}>
                  {wt.accuracyPercent}% ({wt.attempts} Qs)
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Per-Publication Recorded Progress */}
      <div className="rounded-2xl glass-card p-5 space-y-4">
        <h2 className="text-sm font-black text-slate-900 dark:text-white">
          Recorded Progress by Publication
        </h2>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Loading your revision progress...
          </div>
        ) : entitlements.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <BookOpen className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" aria-hidden="true" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No reading progress recorded yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Unlock and open study materials in the reader to track pages read and highlights.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {entitlements.map((item) => {
              const total = Math.max(1, item.pageCount || 1);
              const read = Math.min(total, item.lastReadPage || 0);
              const pct = Math.round((read / total) * 100);
              const docNotesCount = annotations.filter((a) => a.documentId === item.documentId).length;

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                        {item.subjectName}
                      </span>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {item.title.replace(/_/g, " ")}
                      </h3>
                    </div>

                    <Link
                      href={`/student/read/${item.documentId}`}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-700 hover:bg-sky-800 px-4 py-2 text-xs font-bold text-white shadow-sky-soft transition self-start sm:self-auto"
                    >
                      <span>Resume (p. {read})</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <span>
                        Page {read} of {total} • {docNotesCount} note{docNotesCount === 1 ? "" : "s"}
                      </span>
                      <span className="font-black text-sky-700 dark:text-sky-400">{pct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-2 rounded-full bg-sky-600 dark:bg-sky-400 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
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
