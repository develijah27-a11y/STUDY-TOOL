"use client";

import React, { useEffect, useState } from "react";
import { Star, ShieldCheck, MessageSquarePlus } from "lucide-react";

interface ReviewItem {
  id: string;
  studentName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export function DocumentReviews({
  documentId,
  studentId,
  isEntitled,
}: {
  documentId: string;
  studentId?: string;
  isEntitled?: boolean;
}) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadReviews = async () => {
    setLoadingReviews(true);
    try {
      const res = await fetch(`/api/reviews?documentId=${encodeURIComponent(documentId)}`);
      if (!res.ok) return;
      const data = await res.json();
      setReviews(data.reviews || []);
      setAverageRating(data.averageRating || 0);
      setTotalReviews(data.totalReviews || 0);
    } catch {
      // ignore transient load error
    } finally {
      setLoadingReviews(false);
    }
  };

  useEffect(() => {
    if (documentId) loadReviews();
  }, [documentId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) {
      setErrorMsg("Please sign in with your student account to submit a review.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          studentId,
          rating,
          comment,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Could not submit review.");
        return;
      }
      setComment("");
      setSuccessMsg("Your verified buyer review has been published.");
      await loadReviews();
    } catch {
      setErrorMsg("Network error submitting review.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="glass-card rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 mt-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Star className="h-5 w-5 text-orange-500 fill-orange-500" />
            <span>Verified Student Reviews</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Only students who have unlocked this material can leave a rating.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 px-4 py-2">
          <span className="text-2xl font-black text-sky-700 dark:text-sky-300">
            {totalReviews > 0 ? averageRating.toFixed(1) : "—"}
          </span>
          <div className="text-xs">
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`h-3.5 w-3.5 ${
                    n <= Math.round(averageRating)
                      ? "text-orange-500 fill-orange-500"
                      : "text-slate-300 dark:text-slate-600"
                  }`}
                />
              ))}
            </div>
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              {totalReviews} {totalReviews === 1 ? "review" : "reviews"}
            </span>
          </div>
        </div>
      </div>

      {isEntitled && (
        <form onSubmit={handleSubmit} className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <MessageSquarePlus className="h-4 w-4 text-sky-600" />
              Rate this Study Material
            </span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className="p-0.5 transition hover:scale-110"
                  aria-label={`Rate ${n} stars`}
                >
                  <Star
                    className={`h-5 w-5 ${
                      n <= rating
                        ? "text-orange-500 fill-orange-500"
                        : "text-slate-300 dark:text-slate-600"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share how helpful these notes were for your coursework or exams..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          />

          {errorMsg && (
            <p className="animate-error-shake rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-300">
              {errorMsg}
            </p>
          )}
          {successMsg && <p className="text-xs font-semibold text-emerald-600">{successMsg}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-sky-600 hover:bg-sky-700 px-4 py-2 text-xs font-bold text-white transition"
          >
            {submitting ? "Submitting..." : "Submit Verified Review"}
          </button>
        </form>
      )}

      {loadingReviews ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div key={n} className="h-20 rounded-xl skeleton-shimmer" />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No verified student reviews yet. Unlock this publication to be the first to review it.
        </p>
      ) : (
        <div className="space-y-3">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className="animate-liquid-enter rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white/70 dark:bg-slate-800/60 p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {rev.studentName}
                  </span>
                  {rev.verifiedPurchase && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      Verified Buyer
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`h-3.5 w-3.5 ${
                        n <= rev.rating
                          ? "text-orange-500 fill-orange-500"
                          : "text-slate-300 dark:text-slate-600"
                      }`}
                    />
                  ))}
                </div>
              </div>
              {rev.comment && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {rev.comment}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
