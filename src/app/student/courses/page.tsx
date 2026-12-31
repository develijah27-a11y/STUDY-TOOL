"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Layers,
  BookOpen,
  FileText,
  HelpCircle,
  Sparkles,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  RotateCw,
  ArrowRight,
  WifiOff,
} from "lucide-react";
import { formatUGX } from "@/lib/utils";
import { offlineStorage, StudyAnnotation } from "@/lib/offline/offline-storage";
import { SearchableSelect } from "@/components/common/SearchableSelect";
import { resilientFetch } from "@/lib/performance/resilient-fetch";

const COURSE_DIRECTORY_CACHE_KEY = "somaug_course_directory_cache_v1";

interface InstItem {
  id: string;
  name: string;
  shortCode: string;
  district?: string;
}

interface ProgItem {
  id: string;
  institutionId: string;
  code: string;
  name: string;
  degreeLevel: string;
}

interface CourseItem {
  id: string;
  programmeId: string;
  institutionId: string;
  code: string;
  name: string;
  year: number;
  semester: number;
}

interface DocItem {
  id: string;
  title: string;
  description: string;
  courseUnitId: string;
  documentType: string;
  priceUGX: number;
  pageCount: number;
  academicYear?: string;
}

interface QuizQuestionItem {
  id: string;
  courseUnitId: string;
  questionText: string;
  options: string[];
  sourceLabel: "lecturer_verified" | "practice_bank";
}

interface QuizAttemptItem {
  id: string;
  courseUnitId: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  completedAt: string;
}

interface FlashcardItem {
  id: string;
  courseUnitId: string;
  front: string;
  back: string;
  reviewCount: number;
  lastReviewedAt?: string;
}

export default function StudentCoursesPage() {
  const [institutions, setInstitutions] = useState<InstItem[]>([]);
  const [programmes, setProgrammes] = useState<ProgItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [documents, setDocuments] = useState<DocItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);

  const [selectedInstitution, setSelectedInstitution] = useState("inst-mak");
  const [selectedProgramme, setSelectedProgramme] = useState("all");
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [selectedSemester, setSelectedSemester] = useState<string>("all");
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");

  const [activeTab, setActiveTab] = useState<"materials" | "quiz" | "flashcards" | "notes">("materials");

  // Course-unit specific learning state
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptItem[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<{
    attempt: QuizAttemptItem;
    gradedAnswers: Array<{
      questionId: string;
      isCorrect: boolean;
      correctOptionIndex: number;
      explanation?: string;
      sourceLabel: string;
    }>;
  } | null>(null);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [flippedCardIds, setFlippedCardIds] = useState<Set<string>>(new Set());
  const [newCardFront, setNewCardFront] = useState("");
  const [newCardBack, setNewCardBack] = useState("");
  const [creatingCard, setCreatingCard] = useState(false);

  const [unitNotes, setUnitNotes] = useState<StudyAnnotation[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [usingCachedDirectory, setUsingCachedDirectory] = useState(false);

  useEffect(() => {
    if (typeof navigator !== "undefined") setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const loadDirectory = useCallback(async () => {
    let hasCached = false;
    try {
      const raw = localStorage.getItem(COURSE_DIRECTORY_CACHE_KEY);
      if (raw) {
        const cachedDir = JSON.parse(raw);
        if (Array.isArray(cachedDir.courses) && cachedDir.courses.length > 0) {
          setInstitutions(cachedDir.institutions || []);
          setProgrammes(cachedDir.programmes || []);
          setCourses(cachedDir.courses || []);
          setDocuments(cachedDir.documents || []);
          setSelectedCourseId((prev) => prev || cachedDir.courses[0].id);
          hasCached = true;
          setLoading(false);
        }
      }
    } catch { }

    if (!hasCached) setLoading(true);
    setErrorMsg(null);

    try {
      const res = await resilientFetch("/api/student/learning", {
        timeoutMs: 10000,
        retries: 1,
      });
      if (res.ok) {
        const data = await res.json();
        setInstitutions(data.institutions || []);
        setProgrammes(data.programmes || []);
        setCourses(data.courses || []);
        setDocuments(data.documents || []);
        setUsingCachedDirectory(false);
        if (Array.isArray(data.courses) && data.courses.length > 0) {
          setSelectedCourseId((prev) => prev || data.courses[0].id);
        }
        try {
          localStorage.setItem(
            COURSE_DIRECTORY_CACHE_KEY,
            JSON.stringify({
              institutions: data.institutions || [],
              programmes: data.programmes || [],
              courses: data.courses || [],
              documents: data.documents || [],
              cachedAt: Date.now(),
            })
          );
        } catch { }
      } else if (!hasCached) {
        setErrorMsg("Could not load the course directory right now. Please try again.");
      } else {
        setUsingCachedDirectory(true);
      }
    } catch {
      if (hasCached) {
        setUsingCachedDirectory(true);
      } else {
        setErrorMsg("Connect to the internet once to download your course-unit directory.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        if (u.institutionId) setSelectedInstitution(u.institutionId);
      }
    } catch { }

    loadDirectory();
  }, [loadDirectory]);

  const filteredProgrammes = useMemo(
    () => programmes.filter((p) => selectedInstitution === "all" || p.institutionId === selectedInstitution),
    [programmes, selectedInstitution]
  );

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (selectedInstitution !== "all" && c.institutionId !== selectedInstitution) return false;
      if (selectedProgramme !== "all" && c.programmeId !== selectedProgramme) return false;
      if (selectedYear !== "all" && String(c.year) !== selectedYear) return false;
      if (selectedSemester !== "all" && String(c.semester) !== selectedSemester) return false;
      return true;
    });
  }, [courses, selectedInstitution, selectedProgramme, selectedYear, selectedSemester]);

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || filteredCourses[0] || null,
    [courses, selectedCourseId, filteredCourses]
  );

  const loadCourseLearningData = useCallback(async (courseId: string) => {
    if (!courseId) return;
    setQuizResult(null);
    setQuizAnswers({});
    const cacheKey = `somaug_course_learning_${courseId}`;
    try {
      const cachedRaw = localStorage.getItem(cacheKey);
      if (cachedRaw) {
        const cachedData = JSON.parse(cachedRaw);
        setQuizQuestions(cachedData.quizQuestions || []);
        setQuizAttempts(cachedData.quizAttempts || []);
        setFlashcards(cachedData.flashcards || []);
      }
    } catch { }

    try {
      const res = await resilientFetch(`/api/student/learning?courseUnitId=${encodeURIComponent(courseId)}`, {
        timeoutMs: 10000,
        retries: 1,
      });
      if (res.ok) {
        const data = await res.json();
        setQuizQuestions(data.quizQuestions || []);
        setQuizAttempts(data.quizAttempts || []);
        setFlashcards(data.flashcards || []);
        try {
          localStorage.setItem(
            cacheKey,
            JSON.stringify({
              quizQuestions: data.quizQuestions || [],
              quizAttempts: data.quizAttempts || [],
              flashcards: data.flashcards || [],
            })
          );
        } catch { }
      }
    } catch { }

    try {
      const allAnnots = await offlineStorage.getAllAnnotations();
      const docIdsInUnit = new Set(documents.filter((d) => d.courseUnitId === courseId).map((d) => d.id));
      setUnitNotes(allAnnots.filter((a) => docIdsInUnit.has(a.documentId)));
    } catch { }
  }, [documents]);

  useEffect(() => {
    if (activeCourse?.id) {
      loadCourseLearningData(activeCourse.id);
    }
  }, [activeCourse?.id, loadCourseLearningData]);

  const unitDocuments = useMemo(
    () => (activeCourse ? documents.filter((d) => d.courseUnitId === activeCourse.id) : []),
    [documents, activeCourse]
  );

  const handleSubmitQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || submittingQuiz || !isOnline) return;
    setSubmittingQuiz(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_quiz",
          courseUnitId: activeCourse.id,
          answers: quizAnswers,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Could not submit quiz attempt.");
        return;
      }
      setQuizResult({ attempt: data.attempt, gradedAnswers: data.gradedAnswers });
      setQuizAttempts((prev) => [data.attempt, ...prev]);
    } catch {
      setErrorMsg("Network error submitting quiz.");
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleCreateFlashcard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !newCardFront.trim() || !newCardBack.trim() || creatingCard || !isOnline) return;
    setCreatingCard(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_flashcard",
          courseUnitId: activeCourse.id,
          front: newCardFront.trim(),
          back: newCardBack.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFlashcards((prev) => [data.flashcard, ...prev]);
        setNewCardFront("");
        setNewCardBack("");
      } else {
        setErrorMsg(data.error || "Could not create flashcard.");
      }
    } catch {
      setErrorMsg("Network error saving flashcard.");
    } finally {
      setCreatingCard(false);
    }
  };

  const handleReviewFlashcard = async (cardId: string) => {
    if (!activeCourse) return;
    setFlippedCardIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      return next;
    });
    if (!isOnline) return;
    try {
      const res = await fetch("/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review_flashcard",
          courseUnitId: activeCourse.id,
          flashcardId: cardId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.flashcard) {
        setFlashcards((prev) => prev.map((c) => (c.id === cardId ? data.flashcard : c)));
      }
    } catch { }
  };

  const handleDeleteFlashcard = async (cardId: string) => {
    if (!activeCourse || !isOnline) return;
    try {
      await fetch("/api/student/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_flashcard",
          courseUnitId: activeCourse.id,
          flashcardId: cardId,
        }),
      });
      setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
    } catch { }
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Layers className="h-6 w-6 text-sky-600 dark:text-sky-400" />
            <span>Course-Unit Study Hub</span>
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Navigate Institution → Programme → Year → Semester → Course Unit to access notes, past papers, practice quizzes, and flashcards.
          </p>
        </div>
        <Link
          href="/student/progress"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition self-start sm:self-auto"
        >
          <span>View Study Progress</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {usingCachedDirectory && (
        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 px-1">
          <span>Showing saved course directory</span>
          {isOnline && (
            <button
              type="button"
              onClick={loadDirectory}
              className="font-semibold text-sky-700 dark:text-sky-400 hover:underline"
            >
              Refresh
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={loadDirectory}
            className="rounded-lg bg-rose-700 hover:bg-rose-800 text-white px-3 py-1 text-[11px] font-bold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Hierarchy Selectors */}
      <div className="rounded-2xl glass-card p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div>
          <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Institution</label>
          <SearchableSelect
            ariaLabel="Select Institution"
            value={selectedInstitution}
            onChange={(val) => {
              setSelectedInstitution(val);
              setSelectedProgramme("all");
            }}
            placeholder="All Institutions"
            searchPlaceholder="Search Ugandan universities & institutes..."
            options={[
              { value: "all", label: "All Institutions" },
              ...institutions.map((i) => ({
                value: i.id,
                badge: i.shortCode,
                label: i.name,
                keywords: `${i.name} ${i.shortCode}`,
              })),
            ]}
          />
        </div>

        <div>
          <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Programme</label>
          <SearchableSelect
            ariaLabel="Select Programme"
            value={selectedProgramme}
            onChange={(val) => setSelectedProgramme(val)}
            placeholder="All Programmes"
            searchPlaceholder="Search programmes by code or name..."
            options={[
              { value: "all", label: "All Programmes" },
              ...filteredProgrammes.map((p) => ({
                value: p.id,
                badge: p.code,
                label: p.name,
                keywords: `${p.code} ${p.name}`,
              })),
            ]}
          />
        </div>

        <div>
          <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Year</label>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-slate-900 dark:text-white"
          >
            <option value="all">All Years</option>
            <option value="1">Year 1</option>
            <option value="2">Year 2</option>
            <option value="3">Year 3</option>
            <option value="4">Year 4</option>
          </select>
        </div>

        <div>
          <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Semester</label>
          <select
            value={selectedSemester}
            onChange={(e) => setSelectedSemester(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-slate-900 dark:text-white"
          >
            <option value="all">All Semesters</option>
            <option value="1">Semester 1</option>
            <option value="2">Semester 2</option>
          </select>
        </div>

        <div>
          <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Course Unit</label>
          <SearchableSelect
            ariaLabel="Select Course Unit"
            value={activeCourse?.id || ""}
            onChange={(val) => setSelectedCourseId(val)}
            placeholder={filteredCourses.length === 0 ? "No course units match" : "Select course unit..."}
            searchPlaceholder="Search course code (e.g. BBA 2101) or name..."
            emptyText="No course units match your filters."
            options={filteredCourses.map((c) => ({
              value: c.id,
              badge: c.code,
              label: c.name,
              sublabel: `Year ${c.year}, Semester ${c.semester}`,
              keywords: `${c.code} ${c.name}`,
            }))}
          />
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-xs text-slate-500">Loading course units...</div>
      ) : !activeCourse ? (
        <div className="rounded-2xl glass-card p-8 text-center text-xs text-slate-500">
          Select an institution, programme, and course unit above to view materials and revision tools.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Course Unit Header & Tabs */}
          <div className="rounded-2xl glass-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="inline-block rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 px-2.5 py-0.5 text-[11px] font-bold">
                  {activeCourse.code} • Year {activeCourse.year}, Semester {activeCourse.semester}
                </span>
                <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1">
                  {activeCourse.name}
                </h2>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {unitDocuments.length} Material{unitDocuments.length === 1 ? "" : "s"} • {quizQuestions.length} Quiz Qs • {flashcards.length} Flashcards
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs font-bold">
              {[
                { id: "materials", label: `Materials & Past Papers (${unitDocuments.length})`, icon: BookOpen },
                { id: "quiz", label: `Practice Quiz (${quizQuestions.length})`, icon: HelpCircle },
                { id: "flashcards", label: `Flashcards (${flashcards.length})`, icon: Sparkles },
                { id: "notes", label: `My Notes (${unitNotes.length})`, icon: FileText },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id as typeof activeTab)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition ${
                      activeTab === t.id
                        ? "bg-sky-600 text-white shadow-xs"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab 1: Materials & Past Papers */}
          {activeTab === "materials" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {unitDocuments.length === 0 ? (
                <div className="md:col-span-2 rounded-2xl glass-card p-8 text-center text-xs text-slate-500">
                  No published study materials or past papers yet for {activeCourse.code}. Browse the full catalogue or add personal flashcards while waiting for lecturers to publish.
                </div>
              ) : (
                unitDocuments.map((doc) => (
                  <div key={doc.id} className="rounded-2xl glass-card p-4 space-y-3 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="rounded-full bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 px-2.5 py-0.5 border border-orange-200 dark:border-orange-800">
                          {doc.documentType === "past_paper_solution"
                            ? "Lecturer-Provided Past Paper Solution"
                            : doc.documentType.replace(/_/g, " ")}
                        </span>
                        <span className="text-slate-500">{doc.pageCount} pages</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{doc.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{doc.description}</p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        {doc.priceUGX === 0 ? "Free" : formatUGX(doc.priceUGX)}
                      </span>
                      <Link
                        href={`/catalogue/${doc.id}`}
                        className="inline-flex items-center gap-1 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-3.5 py-1.5 text-xs font-bold transition"
                      >
                        <span>Open &amp; Preview</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 2: Practice Quiz */}
          {activeTab === "quiz" && (
            <div className="space-y-4">
              {quizQuestions.length === 0 ? (
                <div className="rounded-2xl glass-card p-8 text-center text-xs text-slate-500">
                  No verified practice questions have been added for {activeCourse.code} yet.
                </div>
              ) : (
                <form onSubmit={handleSubmitQuiz} className="rounded-2xl glass-card p-5 space-y-5">
                  {quizQuestions.map((q, idx) => {
                    const graded = quizResult?.gradedAnswers.find((g) => g.questionId === q.id);
                    return (
                      <div key={q.id} className="space-y-2.5 border-b border-slate-100 dark:border-slate-800 pb-4 last:border-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {idx + 1}. {q.questionText}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                            {q.sourceLabel === "lecturer_verified" ? "Lecturer Verified" : "Practice Question"}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, optIdx) => {
                            const selected = quizAnswers[q.id] === optIdx;
                            return (
                              <label
                                key={optIdx}
                                className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs cursor-pointer transition ${
                                  selected
                                    ? "border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-200 font-semibold"
                                    : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={q.id}
                                  checked={selected}
                                  onChange={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                                />
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                        {graded && (
                          <div
                            className={`rounded-xl p-2.5 text-xs flex items-start gap-2 ${
                              graded.isCorrect
                                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
                                : "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300"
                            }`}
                          >
                            {graded.isCorrect ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                            ) : (
                              <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <span className="font-bold">
                                {graded.isCorrect ? "Correct" : `Incorrect (Correct answer: ${q.options[graded.correctOptionIndex]})`}
                              </span>
                              {graded.explanation && <p className="mt-0.5 opacity-90">{graded.explanation}</p>}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {quizResult && (
                      <div className="text-xs font-black text-slate-900 dark:text-white">
                        Score: {quizResult.attempt.correctCount}/{quizResult.attempt.totalQuestions} ({quizResult.attempt.scorePercent}%)
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={submittingQuiz || !isOnline}
                      className="rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-5 py-2.5 text-xs font-bold transition disabled:opacity-50 ml-auto"
                    >
                      {submittingQuiz ? "Grading..." : "Submit Practice Quiz"}
                    </button>
                  </div>
                </form>
              )}

              {quizAttempts.length > 0 && (
                <div className="rounded-2xl glass-card p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Past Practice Attempts
                  </h3>
                  <div className="space-y-1.5 text-xs">
                    {quizAttempts.map((a) => (
                      <div key={a.id} className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {a.correctCount}/{a.totalQuestions} correct ({a.scorePercent}%)
                        </span>
                        <span className="text-slate-500">{new Date(a.completedAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Flashcards */}
          {activeTab === "flashcards" && (
            <div className="space-y-4">
              <form onSubmit={handleCreateFlashcard} className="rounded-2xl glass-card p-4 space-y-3 text-xs">
                <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Plus className="h-4 w-4 text-sky-600" />
                  <span>Add Flashcard for {activeCourse.code}</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={newCardFront}
                    onChange={(e) => setNewCardFront(e.target.value)}
                    placeholder="Question / Term (Front)"
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    value={newCardBack}
                    onChange={(e) => setNewCardBack(e.target.value)}
                    placeholder="Answer / Definition (Back)"
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingCard || !isOnline}
                  className="rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 font-bold disabled:opacity-50"
                >
                  {creatingCard ? "Saving..." : "Save Flashcard"}
                </button>
              </form>

              {flashcards.length === 0 ? (
                <div className="rounded-2xl glass-card p-8 text-center text-xs text-slate-500">
                  No flashcards created for {activeCourse.code} yet. Add your first revision card above.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {flashcards.map((card) => {
                    const isFlipped = flippedCardIds.has(card.id);
                    return (
                      <div key={card.id} className="rounded-2xl glass-card p-4 space-y-3 flex flex-col justify-between">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            <span>{isFlipped ? "Answer (Back)" : "Prompt (Front)"}</span>
                            <span>Reviewed {card.reviewCount}x</span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white min-h-[48px]">
                            {isFlipped ? card.back : card.front}
                          </p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                          <button
                            type="button"
                            onClick={() => handleReviewFlashcard(card.id)}
                            className="inline-flex items-center gap-1 font-bold text-sky-600 hover:underline"
                          >
                            <RotateCw className="h-3.5 w-3.5" />
                            <span>{isFlipped ? "Show Prompt" : "Flip & Mark Reviewed"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFlashcard(card.id)}
                            disabled={!isOnline}
                            className="text-slate-400 hover:text-rose-600 disabled:opacity-40"
                            aria-label="Delete flashcard"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Personal Notes */}
          {activeTab === "notes" && (
            <div className="rounded-2xl glass-card p-5 space-y-3">
              {unitNotes.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No personal notes or highlights saved for {activeCourse.code} yet. Open any material in the reader to highlight text or add margin notes.
                </p>
              ) : (
                unitNotes.map((n) => (
                  <div key={n.id} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold text-sky-700 dark:text-sky-400">
                      <span>Page {n.pageNumber} • {n.type}</span>
                      <Link href={`/student/read/${n.documentId}`} className="underline">
                        Open in Reader
                      </Link>
                    </div>
                    <p className="text-slate-800 dark:text-slate-200">{n.content}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
