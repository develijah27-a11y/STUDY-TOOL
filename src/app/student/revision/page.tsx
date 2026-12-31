"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Highlighter,
  Search,
  BookOpen,
  Plus,
  Trash2,
  Camera,
  Upload,
  Sparkles,
  X,
  HelpCircle,
  Clock,
  CheckCircle2,
  XCircle,
  Flag,
  AlertTriangle,
  RotateCw,
  Timer,
  Layers,
  Award,
  Edit3,
} from "lucide-react";
import { offlineStorage, StudyAnnotation } from "@/lib/offline/offline-storage";
import { SuccessRingCheck } from "@/components/common/success-ring-check";
import { SearchableSelect } from "@/components/common/SearchableSelect";
import { resilientFetch } from "@/lib/performance/resilient-fetch";

const PENDING_FLASHCARD_REVIEWS_KEY = "somaug_pending_flashcard_reviews_v1";

interface CourseItem {
  id: string;
  code: string;
  name: string;
}

interface AccessibleDoc {
  id: string;
  title: string;
  courseUnitId: string;
  topics?: string[];
}

interface FlashcardItem {
  id: string;
  courseUnitId: string;
  documentId?: string;
  topic?: string;
  front: string;
  back: string;
  masteryStatus?: "known" | "need_revision";
  reviewCount: number;
  isGenerated?: boolean;
}

interface QuizQuestionItem {
  id: string;
  courseUnitId: string;
  documentId?: string;
  topic: string;
  difficulty: "easy" | "medium" | "difficult";
  questionText: string;
  options: string[];
  sourceLabel: string;
  isGenerated?: boolean;
}

interface QuizAttemptItem {
  id: string;
  courseUnitId: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  completedAt: string;
}

interface MockExamItem {
  id: string;
  courseUnitId: string;
  durationMinutes: number;
  status: "in_progress" | "submitted" | "expired";
  isSimulated: boolean;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  weakTopics: string[];
  startedAt: string;
  expiresAt: string;
  submittedAt?: string;
}

interface WeakTopicItem {
  topic: string;
  attempts: number;
  correct: number;
  accuracyPercent: number;
  isWeak: boolean;
}

export default function PersonalRevisionPage() {
  const [activeTool, setActiveTool] = useState<
    "flashcards" | "quiz" | "mock_exam" | "weak_topics" | "notes"
  >("flashcards");

  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [accessibleDocs, setAccessibleDocs] = useState<AccessibleDoc[]>([]);
  const [selectedDocId, setSelectedDocId] = useState("");
  const [loading, setLoading] = useState(true);
  const [statusBanner, setStatusBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Flashcards state
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [flippedIds, setFlippedIds] = useState<Set<string>>(new Set());
  const [newFront, setNewFront] = useState("");
  const [newBack, setNewBack] = useState("");
  const [creatingCard, setCreatingCard] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editFront, setEditFront] = useState("");
  const [editBack, setEditBack] = useState("");
  const [generating, setGenerating] = useState(false);

  // Practice Quiz state
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptItem[]>([]);
  const [quizDifficulty, setQuizDifficulty] = useState<"all" | "easy" | "medium" | "difficult">("all");
  const [quizTopic, setQuizTopic] = useState("all");
  const [quizFeedbackMode, setQuizFeedbackMode] = useState<"immediate" | "end">("end");
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<{
    attempt: QuizAttemptItem;
    gradedAnswers: Array<{
      questionId: string;
      isCorrect: boolean;
      correctOptionIndex: number;
      explanation?: string;
    }>;
  } | null>(null);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  // Mock Exam state
  const [mockExams, setMockExams] = useState<MockExamItem[]>([]);
  const [examDuration, setExamDuration] = useState(15);
  const [examQuestionCount, setExamQuestionCount] = useState(5);
  const [activeExam, setActiveExam] = useState<MockExamItem | null>(null);
  const [activeExamQuestions, setActiveExamQuestions] = useState<QuizQuestionItem[]>([]);
  const [examAnswers, setExamAnswers] = useState<Record<string, number>>({});
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(new Set());
  const [examSecondsLeft, setExamSecondsLeft] = useState(0);
  const [examResult, setExamResult] = useState<{
    exam: MockExamItem;
    gradedAnswers: Array<{
      questionId: string;
      questionText: string;
      options: string[];
      selectedOptionIndex: number;
      correctOptionIndex: number;
      isCorrect: boolean;
      explanation?: string;
      topic: string;
    }>;
  } | null>(null);
  const [submittingExam, setSubmittingExam] = useState(false);

  // Weak Topics
  const [weakTopics, setWeakTopics] = useState<WeakTopicItem[]>([]);

  // Notes & Photos (preserved from existing Personal Revision)
  const [annotations, setAnnotations] = useState<StudyAnnotation[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [modalTab, setModalTab] = useState<"photo" | "text">("photo");
  const [newNoteSubject, setNewNoteSubject] = useState("");
  const [newNoteText, setNewNoteText] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [lightboxAnnotation, setLightboxAnnotation] = useState<StudyAnnotation | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const loadLearningWorkspace = useCallback(async (courseId: string) => {
    const cacheKey = `somaug_revision_cache_${courseId || "default"}`;
    let hasCached = false;
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const cached = JSON.parse(raw);
        setCourses(cached.courses || []);
        const docs: AccessibleDoc[] = cached.accessibleDocuments || [];
        setAccessibleDocs(docs);
        setFlashcards(cached.flashcards || []);
        setQuizQuestions(cached.quizQuestions || []);
        setQuizAttempts(cached.quizAttempts || []);
        setMockExams(cached.mockExams || []);
        setWeakTopics(cached.weakTopics || []);
        if (!courseId && Array.isArray(cached.courses) && cached.courses.length > 0) {
          setSelectedCourseId(cached.courses[0].id);
        }
        hasCached = true;
        setLoading(false);
      }
    } catch { }

    if (!hasCached) setLoading(true);
    try {
      const [learnRes, localAnnots] = await Promise.all([
        resilientFetch(`/api/student/learning?courseUnitId=${encodeURIComponent(courseId)}`, {
          cache: "no-store",
          timeoutMs: 10000,
          retries: 1,
        }).catch(() => null),
        offlineStorage.getAllAnnotations().catch(() => []),
      ]);
      setAnnotations(localAnnots);

      if (learnRes && learnRes.ok) {
        const data = await learnRes.json();
        setCourses(data.courses || []);
        const docs: AccessibleDoc[] = data.accessibleDocuments || [];
        setAccessibleDocs(docs);
        setFlashcards(data.flashcards || []);
        setQuizQuestions(data.quizQuestions || []);
        setQuizAttempts(data.quizAttempts || []);
        setMockExams(data.mockExams || []);
        setWeakTopics(data.weakTopics || []);
        if (!courseId && Array.isArray(data.courses) && data.courses.length > 0) {
          setSelectedCourseId(data.courses[0].id);
        }
        setSelectedDocId((prev) =>
          docs.some((d) => d.id === prev) ? prev : docs[0]?.id || ""
        );
        try {
          localStorage.setItem(cacheKey, JSON.stringify(data));
        } catch { }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const syncPendingReviews = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      try {
        const raw = localStorage.getItem(PENDING_FLASHCARD_REVIEWS_KEY);
        if (!raw) return;
        const pending: Array<{ courseUnitId: string; flashcardId: string; outcome: "known" | "need_revision" }> = JSON.parse(raw);
        if (!Array.isArray(pending) || pending.length === 0) return;

        const remaining: typeof pending = [];
        for (const item of pending) {
          try {
            const res = await fetch("/api/student/learning", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "review_flashcard",
                courseUnitId: item.courseUnitId,
                flashcardId: item.flashcardId,
                outcome: item.outcome,
              }),
            });
            if (!res.ok && res.status >= 500) remaining.push(item);
          } catch {
            remaining.push(item);
          }
        }
        if (remaining.length === 0) {
          localStorage.removeItem(PENDING_FLASHCARD_REVIEWS_KEY);
        } else {
          localStorage.setItem(PENDING_FLASHCARD_REVIEWS_KEY, JSON.stringify(remaining));
        }
      } catch { }
    };

    syncPendingReviews();
    window.addEventListener("online", syncPendingReviews);
    return () => window.removeEventListener("online", syncPendingReviews);
  }, []);

  useEffect(() => {
    loadLearningWorkspace(selectedCourseId);
  }, [selectedCourseId, loadLearningWorkspace]);

  // Mock Exam Countdown + Auto-submit
  const handleSubmitMockExam = useCallback(
    async (isAuto = false) => {
      if (!activeExam || submittingExam) return;
      if (!isAuto) {
        const unanswered = activeExamQuestions.filter((q) => typeof examAnswers[q.id] !== "number").length;
        if (
          unanswered > 0 &&
          !window.confirm(`You have ${unanswered} unanswered question(s). Submit simulated examination anyway?`)
        ) {
          return;
        }
      }
      setSubmittingExam(true);
      try {
        const res = await fetch("/api/student/learning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "submit_mock_exam",
            examId: activeExam.id,
            answers: examAnswers,
          }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setExamResult({ exam: data.exam, gradedAnswers: data.gradedAnswers });
          setActiveExam(null);
          setStatusBanner({
            type: "success",
            text: isAuto ? "Time expired — examination submitted automatically." : "Simulated examination submitted.",
          });
          loadLearningWorkspace(selectedCourseId);
        }
      } finally {
        setSubmittingExam(false);
      }
    },
    [activeExam, activeExamQuestions, examAnswers, submittingExam, selectedCourseId, loadLearningWorkspace]
  );

  useEffect(() => {
    if (!activeExam || activeExam.status !== "in_progress") return;
    const tick = () => {
      const remaining = Math.max(0, Math.floor((new Date(activeExam.expiresAt).getTime() - Date.now()) / 1000));
      setExamSecondsLeft(remaining);
      if (remaining === 0) {
        handleSubmitMockExam(true);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeExam, handleSubmitMockExam]);

  const handleGenerateFromMaterial = async (mode: "flashcards" | "quiz") => {
    if (!selectedDocId || generating) return;
    setGenerating(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_from_material",
          documentId: selectedDocId,
          mode,
          difficulty: quizDifficulty === "all" ? "medium" : quizDifficulty,
          count: 6,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setStatusBanner({
          type: "error",
          text: data.error || "Could not extract enough readable text from this PDF.",
        });
        return;
      }
      setStatusBanner({
        type: "success",
        text:
          mode === "flashcards"
            ? `Generated ${data.flashcards.length} grounded flashcards from your material.`
            : `Generated ${data.questions.length} grounded practice questions from your material.`,
      });
      await loadLearningWorkspace(selectedCourseId);
    } finally {
      setGenerating(false);
    }
  };

  const handleReviewFlashcard = async (cardId: string, outcome: "known" | "need_revision") => {
    const applyLocal = (updatedCard?: FlashcardItem) => {
      setFlashcards((prev) =>
        prev
          .map((c) =>
            c.id === cardId
              ? updatedCard || { ...c, masteryStatus: outcome, reviewCount: (c.reviewCount || 0) + 1 }
              : c
          )
          .sort((a, b) => (a.masteryStatus === "need_revision" ? 0 : 1) - (b.masteryStatus === "need_revision" ? 0 : 1))
      );
    };

    const queueOfflineReview = () => {
      try {
        const raw = localStorage.getItem(PENDING_FLASHCARD_REVIEWS_KEY);
        const list: Array<{ courseUnitId: string; flashcardId: string; outcome: "known" | "need_revision" }> = raw
          ? JSON.parse(raw)
          : [];
        const deduped = list.filter((i) => i.flashcardId !== cardId);
        deduped.push({ courseUnitId: selectedCourseId, flashcardId: cardId, outcome });
        localStorage.setItem(PENDING_FLASHCARD_REVIEWS_KEY, JSON.stringify(deduped));
      } catch { }
      applyLocal();
      setStatusBanner({ type: "success", text: "Saved locally — will sync when online." });
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      queueOfflineReview();
      return;
    }

    try {
      const res = await fetch("/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review_flashcard",
          courseUnitId: selectedCourseId,
          flashcardId: cardId,
          outcome,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.flashcard) {
        if (res.status >= 500) {
          queueOfflineReview();
          return;
        }
        setStatusBanner({ type: "error", text: data.error || "Could not save flashcard review." });
        return;
      }
      applyLocal(data.flashcard);
    } catch {
      queueOfflineReview();
    }
  };

  const handleCreateFlashcard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFront.trim() || !newBack.trim() || creatingCard) return;
    setCreatingCard(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_flashcard",
          courseUnitId: selectedCourseId,
          documentId: selectedDocId || undefined,
          front: newFront.trim(),
          back: newBack.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.flashcard) {
        setStatusBanner({ type: "error", text: data.error || "Could not create flashcard." });
        return;
      }
      setFlashcards((prev) => [data.flashcard, ...prev]);
      setNewFront("");
      setNewBack("");
      setStatusBanner({ type: "success", text: "Flashcard saved to your deck." });
    } catch {
      setStatusBanner({ type: "error", text: "Network error while saving flashcard." });
    } finally {
      setCreatingCard(false);
    }
  };

  const handleSaveEditFlashcard = async (cardId: string) => {
    if (!editFront.trim() || !editBack.trim()) return;
    try {
      const res = await fetch("/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit_flashcard",
          flashcardId: cardId,
          front: editFront.trim(),
          back: editBack.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.flashcard) {
        setStatusBanner({ type: "error", text: data.error || "Could not update flashcard." });
        return;
      }
      setFlashcards((prev) => prev.map((c) => (c.id === cardId ? data.flashcard : c)));
      setEditingCardId(null);
      setStatusBanner({ type: "success", text: "Flashcard updated." });
    } catch {
      setStatusBanner({ type: "error", text: "Network error updating flashcard." });
    }
  };

  const handleDeleteFlashcard = async (cardId: string) => {
    try {
      const res = await fetch("/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_flashcard", flashcardId: cardId }),
      });
      if (res.ok) {
        setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
        setStatusBanner({ type: "success", text: "Flashcard deleted." });
      }
    } catch {
      setStatusBanner({ type: "error", text: "Could not delete flashcard." });
    }
  };

  const filteredQuizQuestions = useMemo(() => {
    return quizQuestions.filter((q) => {
      if (quizDifficulty !== "all" && q.difficulty !== quizDifficulty) return false;
      if (quizTopic !== "all" && q.topic !== quizTopic) return false;
      return true;
    });
  }, [quizQuestions, quizDifficulty, quizTopic]);

  const availableTopics = useMemo(
    () => Array.from(new Set(quizQuestions.map((q) => q.topic || "General"))),
    [quizQuestions]
  );

  const handleSubmitQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (filteredQuizQuestions.length === 0 || submittingQuiz) return;
    setSubmittingQuiz(true);
    try {
      const res = await fetch("/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_quiz",
          courseUnitId: selectedCourseId,
          questionIds: filteredQuizQuestions.map((q) => q.id),
          answers: quizAnswers,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setQuizResult({ attempt: data.attempt, gradedAnswers: data.gradedAnswers });
        setQuizAttempts((prev) => [data.attempt, ...prev]);
        if (data.weakTopics) setWeakTopics(data.weakTopics);
      }
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleStartMockExam = async () => {
    setExamResult(null);
    const res = await fetch("/api/student/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "start_mock_exam",
        courseUnitId: selectedCourseId,
        durationMinutes: examDuration,
        questionCount: examQuestionCount,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      setStatusBanner({ type: "error", text: data.error || "Could not start simulated examination." });
      return;
    }
    setActiveExam(data.exam);
    setActiveExamQuestions(data.questions || []);
    setExamAnswers({});
    setFlaggedIds(new Set());
  };

  const handleReportQuestion = async (questionId: string) => {
    const reason = window.prompt("Briefly describe why this question is incorrect or confusing:");
    if (!reason || !reason.trim()) return;
    const res = await fetch("/api/student/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "report_question", questionId, reason: reason.trim() }),
    });
    if (res.ok) {
      setStatusBanner({ type: "success", text: "Thank you — question flagged for academic review." });
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhotoDataUrl(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  const handleSavePersonalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim() && !photoDataUrl) return;
    const saved = await offlineStorage.saveAnnotation({
      id: `rev-${Date.now()}`,
      documentId: selectedDocId || "personal-revision",
      pageNumber: 1,
      type: photoDataUrl ? "photo" : "note",
      title: newNoteSubject.trim() || "Revision Note",
      content: newNoteText.trim() || undefined,
      imageUrl: photoDataUrl || undefined,
      createdAt: new Date().toISOString(),
    });
    setAnnotations((prev) => [saved, ...prev]);
    setNewNoteSubject("");
    setNewNoteText("");
    setPhotoDataUrl(null);
    setShowAddModal(false);
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header + Course Unit & Material Selector */}
      <div className="rounded-2xl bg-sky-600 dark:bg-sky-950 text-white p-5 sm:p-6 space-y-4 shadow-sm border border-sky-500/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Personal Revision &amp; Exam Prep
            </h1>
            <p className="text-xs text-sky-100 mt-0.5">
              Flashcards, topic quizzes, timed simulated exams, weak-topic detection, and personal notes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/student/focus"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold transition"
            >
              <Timer className="h-3.5 w-3.5" />
              <span>Start Focus Mode</span>
            </Link>
            <Link
              href="/student/progress"
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 px-3.5 py-2 text-xs font-bold transition"
            >
              <Award className="h-3.5 w-3.5" />
              <span>Progress</span>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-bold text-sky-100 mb-1">Course Unit</label>
            <SearchableSelect
              ariaLabel="Select Course Unit"
              value={selectedCourseId}
              onChange={(val) => setSelectedCourseId(val)}
              placeholder="Search course units..."
              searchPlaceholder="Search by code (e.g. BBA 2101) or name..."
              options={courses.map((c) => ({
                value: c.id,
                badge: c.code,
                label: c.name,
                keywords: `${c.code} ${c.name}`,
              }))}
            />
          </div>
          <div>
            <label className="block font-bold text-sky-100 mb-1">Source Material (Accessible PDF)</label>
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full rounded-xl bg-white/95 dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-2 font-semibold outline-none"
            >
              {accessibleDocs.length === 0 ? (
                <option value="">No unlocked materials in this unit yet</option>
              ) : (
                accessibleDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      </div>

      {statusBanner && (
        <div
          role={statusBanner.type === "error" ? "alert" : "status"}
          className={`rounded-xl border p-3.5 text-xs font-bold flex items-center justify-between gap-3 ${
            statusBanner.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
              : "bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {statusBanner.type === "success" ? (
              <SuccessRingCheck size="sm" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
          <button type="button" onClick={() => setStatusBanner(null)} className="opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 5 Tool Tabs */}
      <div className="flex flex-wrap gap-2 text-xs font-bold">
        {[
          { id: "flashcards", label: `Flashcards (${flashcards.length})`, icon: Sparkles },
          { id: "quiz", label: `Practice Quizzes (${filteredQuizQuestions.length})`, icon: HelpCircle },
          { id: "mock_exam", label: "Mock Examinations", icon: Clock },
          { id: "weak_topics", label: `Weak Topics (${weakTopics.filter((w) => w.isWeak).length})`, icon: AlertTriangle },
          { id: "notes", label: `Personal Notes (${annotations.length})`, icon: Highlighter },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTool(tab.id as typeof activeTool)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 transition ${
                activeTool === tab.id
                  ? "bg-sky-600 text-white shadow-xs"
                  : "glass-card text-slate-700 dark:text-slate-300 hover:border-sky-400"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB A: FLASHCARDS */}
      {activeTool === "flashcards" && (
        <div className="space-y-5">
          <div className="rounded-2xl glass-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  Interactive Flashcards
                </h2>
                <p className="text-xs text-slate-500">
                  Cards marked &ldquo;Need revision&rdquo; are automatically prioritized first.
                </p>
              </div>
              <button
                type="button"
                disabled={!selectedDocId || generating}
                onClick={() => handleGenerateFromMaterial("flashcards")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white px-4 py-2 text-xs font-bold transition"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{generating ? "Extracting PDF..." : "Generate from Selected PDF"}</span>
              </button>
            </div>

            <form onSubmit={handleCreateFlashcard} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              <input
                type="text"
                required
                value={newFront}
                onChange={(e) => setNewFront(e.target.value)}
                placeholder="Concept or question (Front)"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
              <input
                type="text"
                required
                value={newBack}
                onChange={(e) => setNewBack(e.target.value)}
                placeholder="Answer or explanation (Back)"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
              <button
                type="submit"
                disabled={creatingCard}
                className="rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white px-4 py-2 font-bold"
              >
                {creatingCard ? "Saving..." : "Add Flashcard"}
              </button>
            </form>
            {accessibleDocs.length === 0 && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
                No unlocked PDF is available for this course unit yet, so automatic PDF generation is unavailable. Unlock a material in{" "}
                <Link href="/catalogue" className="underline font-bold">
                  Explore
                </Link>{" "}
                or add flashcards manually above.
              </p>
            )}
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading flashcards...</div>
          ) : flashcards.length === 0 ? (
            <div className="rounded-2xl glass-card p-8 text-center text-xs text-slate-500">
              No flashcards yet for this course unit. Generate from an unlocked PDF or add one above.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {flashcards.map((card) => {
                const flipped = flippedIds.has(card.id);
                const isEditing = editingCardId === card.id;
                return (
                  <div key={card.id} className="rounded-2xl glass-card p-4 space-y-3 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full ${
                            card.masteryStatus === "known"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {card.masteryStatus === "known" ? "Known" : "Needs Revision"} • {card.reviewCount}x
                        </span>
                        <div className="flex items-center gap-1.5">
                          {card.isGenerated && <span className="text-sky-600">PDF Grounded</span>}
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingCardId(null);
                              } else {
                                setEditingCardId(card.id);
                                setEditFront(card.front);
                                setEditBack(card.back);
                              }
                            }}
                            aria-label="Edit flashcard"
                            className="p-1 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFlashcard(card.id)}
                            aria-label="Delete flashcard"
                            className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2 pt-1 text-xs">
                          <input
                            type="text"
                            value={editFront}
                            onChange={(e) => setEditFront(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-semibold"
                            placeholder="Front prompt"
                          />
                          <textarea
                            rows={2}
                            value={editBack}
                            onChange={(e) => setEditBack(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                            placeholder="Back answer"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveEditFlashcard(card.id)}
                              className="rounded-lg bg-sky-600 text-white px-3 py-1 font-bold"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCardId(null)}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 font-bold"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setFlippedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(card.id)) next.delete(card.id);
                              else next.add(card.id);
                              return next;
                            })
                          }
                          className="w-full text-left py-2"
                        >
                          <div className="text-[10px] font-bold text-slate-400 uppercase mb-1">
                            {flipped ? "Answer (Tap to hide)" : "Prompt (Tap to reveal)"}
                          </div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {flipped ? card.back : card.front}
                          </p>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <button
                        type="button"
                        onClick={() => handleReviewFlashcard(card.id, "known")}
                        className="flex-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white py-1.5 font-bold"
                      >
                        Know it
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewFlashcard(card.id, "need_revision")}
                        className="flex-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 py-1.5 font-bold"
                      >
                        Need revision
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB B: TOPIC-BASED PRACTICE QUIZZES */}
      {activeTool === "quiz" && (
        <div className="space-y-5">
          <div className="rounded-2xl glass-card p-5 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  Topic-Based Practice Quizzes
                </h2>
                <p className="text-slate-500">Filter by topic or difficulty, or generate grounded questions from your PDF.</p>
              </div>
              <button
                type="button"
                disabled={!selectedDocId || generating}
                onClick={() => handleGenerateFromMaterial("quiz")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white px-4 py-2 font-bold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{generating ? "Extracting PDF..." : "Generate Quiz from PDF"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={quizTopic}
                onChange={(e) => setQuizTopic(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="all">All Topics</option>
                {availableTopics.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <select
                value={quizDifficulty}
                onChange={(e) => setQuizDifficulty(e.target.value as typeof quizDifficulty)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="all">All Difficulties</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="difficult">Difficult</option>
              </select>
              <select
                value={quizFeedbackMode}
                onChange={(e) => setQuizFeedbackMode(e.target.value as typeof quizFeedbackMode)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="end">Feedback: After Submission</option>
                <option value="immediate">Feedback: Immediate Check</option>
              </select>
            </div>
          </div>

          {filteredQuizQuestions.length === 0 ? (
            <div className="rounded-2xl glass-card p-8 text-center text-xs text-slate-500">
              No practice questions match this filter yet.
            </div>
          ) : (
            <form onSubmit={handleSubmitQuiz} className="rounded-2xl glass-card p-5 space-y-5">
              {filteredQuizQuestions.map((q, idx) => {
                const graded = quizResult?.gradedAnswers.find((g) => g.questionId === q.id);
                return (
                  <div key={q.id} className="space-y-2.5 border-b border-slate-100 dark:border-slate-800 pb-4 last:border-0">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {idx + 1}. {q.questionText}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 uppercase">
                          {q.difficulty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleReportQuestion(q.id)}
                          title="Report incorrect or confusing question"
                          className="text-slate-400 hover:text-rose-500 p-1"
                        >
                          <Flag className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => (
                        <label
                          key={optIdx}
                          className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs cursor-pointer ${
                            quizAnswers[q.id] === optIdx
                              ? "border-sky-500 bg-sky-50 dark:bg-sky-950/50 font-semibold"
                              : "border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`quiz-${q.id}`}
                            checked={quizAnswers[q.id] === optIdx}
                            onChange={() => setQuizAnswers((p) => ({ ...p, [q.id]: optIdx }))}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                    {graded && (
                      <div
                        className={`rounded-xl p-2.5 text-xs flex items-start gap-2 ${
                          graded.isCorrect
                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
                            : "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300"
                        }`}
                      >
                        {graded.isCorrect ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
                        <div>
                          <div className="font-bold">
                            {graded.isCorrect ? "Correct" : `Incorrect (Answer: ${q.options[graded.correctOptionIndex]})`}
                          </div>
                          {graded.explanation && <p className="mt-0.5 opacity-90">{graded.explanation}</p>}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center justify-between gap-3">
                {quizResult && (
                  <div className="flex items-center gap-2 text-xs font-black text-emerald-700 dark:text-emerald-400">
                    <SuccessRingCheck size="sm" />
                    <span>
                      Score: {quizResult.attempt.correctCount}/{quizResult.attempt.totalQuestions} ({quizResult.attempt.scorePercent}%)
                    </span>
                  </div>
                )}
                <div className="flex gap-2 ml-auto">
                  {quizResult && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuizResult(null);
                        setQuizAnswers({});
                      }}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-bold"
                    >
                      Retry Quiz
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={submittingQuiz}
                    className="rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-5 py-2.5 text-xs font-bold disabled:opacity-50"
                  >
                    {submittingQuiz ? "Grading..." : "Submit Practice Quiz"}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB C: TIMED MOCK EXAMINATIONS */}
      {activeTool === "mock_exam" && (
        <div className="space-y-5">
          {!activeExam ? (
            <div className="rounded-2xl glass-card p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="inline-block rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 px-2.5 py-0.5 text-[10px] font-bold uppercase mb-1">
                    Simulated Examination
                  </span>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">
                    Timed Mock Examination
                  </h2>
                  <p className="text-slate-500">
                    Answers and explanations stay hidden until you submit or the timer expires.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">Duration</label>
                  <select
                    value={examDuration}
                    onChange={(e) => setExamDuration(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    <option value={10}>10 Minutes</option>
                    <option value={20}>20 Minutes</option>
                    <option value={45}>45 Minutes</option>
                    <option value={60}>1 Hour</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Question Count</label>
                  <select
                    value={examQuestionCount}
                    onChange={(e) => setExamQuestionCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    <option value={5}>Up to 5 Questions</option>
                    <option value={10}>Up to 10 Questions</option>
                    <option value={20}>Up to 20 Questions</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleStartMockExam}
                    className="w-full rounded-xl bg-sky-600 hover:bg-sky-700 text-white py-2.5 font-bold"
                  >
                    Start Timed Exam
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl glass-card p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-amber-600">Simulated Examination in Progress</span>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    {activeExamQuestions.length} Questions • Answers Hidden
                  </h3>
                </div>
                <div className="rounded-xl bg-slate-900 text-white px-4 py-2 font-mono text-sm font-black">
                  {formatCountdown(examSecondsLeft)}
                </div>
              </div>

              {activeExamQuestions.map((q, idx) => (
                <div key={q.id} className="space-y-2 border-b border-slate-100 dark:border-slate-800 pb-4 last:border-0">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span>
                      {idx + 1}. {q.questionText}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFlaggedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(q.id)) next.delete(q.id);
                          else next.add(q.id);
                          return next;
                        })
                      }
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                        flaggedIds.has(q.id) ? "bg-amber-400 text-slate-950" : "bg-slate-100 dark:bg-slate-800"
                      }`}
                    >
                      {flaggedIds.has(q.id) ? "Flagged for Review" : "Mark for Review"}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => (
                      <label
                        key={optIdx}
                        className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs cursor-pointer ${
                          examAnswers[q.id] === optIdx
                            ? "border-sky-500 bg-sky-50 dark:bg-sky-950/50 font-semibold"
                            : "border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`exam-${q.id}`}
                          checked={examAnswers[q.id] === optIdx}
                          onChange={() => {
                            const updated = { ...examAnswers, [q.id]: optIdx };
                            setExamAnswers(updated);
                            fetch("/api/student/learning", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                action: "save_mock_exam_progress",
                                examId: activeExam.id,
                                answers: updated,
                              }),
                            }).catch(() => {});
                          }}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={submittingExam}
                  onClick={() => handleSubmitMockExam(false)}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-xs font-bold"
                >
                  {submittingExam ? "Submitting..." : "Submit Examination"}
                </button>
              </div>
            </div>
          )}

          {examResult && (
            <div className="rounded-2xl glass-card p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <SuccessRingCheck size="md" />
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Simulated Examination Result: {examResult.exam.correctCount}/{examResult.exam.totalQuestions} ({examResult.exam.scorePercent}%)
                  </h3>
                  {examResult.exam.weakTopics.length > 0 && (
                    <p className="text-xs text-amber-700 dark:text-amber-300 font-semibold">
                      Topics to review: {examResult.exam.weakTopics.join(", ")}
                    </p>
                  )}
                </div>
              </div>
              <div className="space-y-2 text-xs">
                {examResult.gradedAnswers.map((g, i) => (
                  <div key={g.questionId} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1">
                    <div className="font-bold">
                      {i + 1}. {g.questionText} —{" "}
                      <span className={g.isCorrect ? "text-emerald-600" : "text-rose-600"}>
                        {g.isCorrect ? "Correct" : `Incorrect (Correct: ${g.options[g.correctOptionIndex]})`}
                      </span>
                    </div>
                    {g.explanation && <p className="text-slate-500">{g.explanation}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {mockExams.filter((e) => e.status === "submitted").length > 0 && (
            <div className="rounded-2xl glass-card p-4 space-y-2 text-xs">
              <h3 className="font-bold uppercase text-slate-500">Completed Simulated Examinations</h3>
              {mockExams
                .filter((e) => e.status === "submitted")
                .map((e) => (
                  <div key={e.id} className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
                    <span className="font-bold">
                      Score: {e.correctCount}/{e.totalQuestions} ({e.scorePercent}%)
                    </span>
                    <span className="text-slate-500">{e.submittedAt ? new Date(e.submittedAt).toLocaleString() : ""}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* TAB D: WEAK-TOPIC DETECTION */}
      {activeTool === "weak_topics" && (
        <div className="rounded-2xl glass-card p-5 space-y-4">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">
            Topic Performance &amp; Weak-Topic Detection
          </h2>
          {weakTopics.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Complete at least 2 questions on a topic in Practice Quizzes or Mock Examinations to see real topic performance.
            </p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {weakTopics.map((w) => (
                <div key={w.topic} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{w.topic}</div>
                    <div className="text-slate-500">
                      {w.correct}/{w.attempts} correct ({w.accuracyPercent}%)
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        w.isWeak
                          ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                          : w.attempts < 2
                            ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                      }`}
                    >
                      {w.isWeak ? "Needs Revision" : w.attempts < 2 ? "Need More Attempts" : "Strong"}
                    </span>
                    {w.isWeak && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuizTopic(w.topic);
                          setActiveTool("quiz");
                        }}
                        className="rounded-lg bg-sky-600 text-white px-3 py-1 font-bold"
                      >
                        Practise Topic
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB E: PERSONAL NOTES & PHOTO VAULT */}
      {activeTool === "notes" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search saved notes..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 text-xs font-bold"
            >
              <Plus className="h-4 w-4" />
              <span>Add Note / Photo</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {annotations
              .filter((a) => {
                const q = searchQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  (a.title || "").toLowerCase().includes(q) ||
                  (a.content || "").toLowerCase().includes(q)
                );
              })
              .map((a) => (
                <div key={a.id} className="rounded-2xl glass-card p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sky-700 dark:text-sky-400">
                      {a.title || `Page ${a.pageNumber}`}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await offlineStorage.deleteAnnotation(a.id, a.documentId);
                        setAnnotations((prev) => prev.filter((item) => item.id !== a.id));
                      }}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {a.imageUrl && (
                    <img
                      src={a.imageUrl}
                      alt={a.title || "Note photo"}
                      onClick={() => setLightboxAnnotation(a)}
                      className="w-full h-36 object-cover rounded-xl cursor-pointer"
                    />
                  )}
                  {a.content && <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{a.content}</p>}
                </div>
              ))}
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSavePersonalNote} className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">Add Personal Revision Note</h3>
              <button type="button" onClick={() => setShowAddModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setModalTab("photo")}
                className={`flex-1 py-1.5 rounded-lg font-bold ${modalTab === "photo" ? "bg-sky-600 text-white" : "bg-slate-100 dark:bg-slate-800"}`}
              >
                Photo
              </button>
              <button
                type="button"
                onClick={() => setModalTab("text")}
                className={`flex-1 py-1.5 rounded-lg font-bold ${modalTab === "text" ? "bg-sky-600 text-white" : "bg-slate-100 dark:bg-slate-800"}`}
              >
                Text Note
              </button>
            </div>
            <input
              type="text"
              value={newNoteSubject}
              onChange={(e) => setNewNoteSubject(e.target.value)}
              placeholder="Topic or Title"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
            />
            {modalTab === "photo" && (
              <div className="flex gap-2">
                <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} className="hidden" />
                <input ref={galleryInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                <button type="button" onClick={() => cameraInputRef.current?.click()} className="flex-1 py-2 rounded-xl border border-slate-300 font-bold inline-flex items-center justify-center gap-1">
                  <Camera className="h-4 w-4" /> Camera
                </button>
                <button type="button" onClick={() => galleryInputRef.current?.click()} className="flex-1 py-2 rounded-xl border border-slate-300 font-bold inline-flex items-center justify-center gap-1">
                  <Upload className="h-4 w-4" /> Gallery
                </button>
              </div>
            )}
            <textarea
              rows={3}
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder="Write your revision summary..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
            />
            <button type="submit" className="w-full rounded-xl bg-sky-600 hover:bg-sky-700 text-white py-2.5 font-bold">
              Save Note
            </button>
          </form>
        </div>
      )}

      {lightboxAnnotation?.imageUrl && (
        <div onClick={() => setLightboxAnnotation(null)} className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <img src={lightboxAnnotation.imageUrl} alt="Full view" className="max-h-[85vh] max-w-full rounded-2xl" />
        </div>
      )}
    </div>
  );
}
