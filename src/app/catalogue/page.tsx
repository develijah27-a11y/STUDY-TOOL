"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { formatUGX } from "@/lib/utils";
import { scorePublicationMatch } from "@/lib/search/publication-search";
import {
  Search,
  RotateCcw,
  CheckCircle2,
  FileText,
  BookOpen,
  GraduationCap,
  Sparkles,
  SlidersHorizontal,
  ArrowLeft,
} from "lucide-react";

interface EnrichedDoc {
  id: string;
  accessCode?: string;
  title: string;
  description: string;
  institutionId: string;
  institutionName: string;
  institutionShortCode: string;
  programmeId?: string;
  programmeCode: string;
  courseUnitId: string;
  courseCode: string;
  courseName: string;
  documentType: string;
  priceUGX: number;
  pageCount: number;
  currentVersion: number;
  topics: string[];
  allowedPreviewPages: number[];
  lecturerName: string;
  lecturerDepartment: string;
  lecturerVerified: boolean;
  salesCount: number;
}

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  lecture_notes: "Lecture Notes",
  past_paper_solution: "Past Paper Solution",
  study_guide: "Study Guide",
  lab_manual: "Lab Manual",
  curriculum_summary: "Summary / Cheat Sheet",
  textbook_supplement: "Textbook Supplement",
  assignment_guide: "Assignment Guide",
};

export default function CataloguePage() {
  const [documents, setDocuments] = useState<EnrichedDoc[]>([]);
  const [institutions, setInstitutions] = useState<Array<{ id: string; name: string; shortCode: string }>>([]);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; name: string; institutionId: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [userRole, setUserRole] = useState<string | null>(null);
  const [studentSession, setStudentSession] = useState<{
    institutionId?: string;
    institutionName?: string;
    courseUnits?: string[];
    department?: string;
  } | null>(null);
  const [viewMode, setViewMode] = useState<"cards" | "directory">("cards");

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedInstitution, setSelectedInstitution] = useState("all");
  const [selectedCourse, setSelectedCourse] = useState("all");
  const [selectedType, setSelectedType] = useState("all");
  const [maxPrice, setMaxPrice] = useState<number>(100000);
  const [prioritizeAcademicProfile, setPrioritizeAcademicProfile] = useState(false);
  const [sortBy, setSortBy] = useState<"relevant" | "price_asc" | "price_desc" | "sales">("relevant");

  useEffect(() => {
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        if (u.role) setUserRole(u.role);
        if (u.role === "student" && (u.institutionId || u.activeCourseUnits?.length)) {
          setStudentSession({
            institutionId: u.institutionId,
            institutionName: u.institutionName,
            courseUnits: u.activeCourseUnits || [],
            department: u.department,
          });
          setPrioritizeAcademicProfile(true);
        }
      }
    } catch { }

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qParam = params.get("q");
      const instParam = params.get("institutionId");
      if (qParam) setSearchQuery(qParam);
      if (instParam) setSelectedInstitution(instParam);
    }

    async function loadCatalogue() {
      setLoading(true);
      try {
        const res = await fetch("/api/catalogue");
        if (res.ok) {
          const data = await res.json();
          const apiDocs: EnrichedDoc[] = Array.isArray(data?.documents) ? data.documents : [];
          let mergedDocs = apiDocs;
          try {
            const localDocs: EnrichedDoc[] = JSON.parse(localStorage.getItem("somaug_published_docs") || "[]");
            if (Array.isArray(localDocs) && localDocs.length > 0) {
              const seen = new Set(apiDocs.map((d) => d.id));
              const extra = localDocs.filter((d) => d && d.id && !seen.has(d.id));
              mergedDocs = [...extra, ...apiDocs];
            }
          } catch { }
          setDocuments(mergedDocs);
          setInstitutions(Array.isArray(data?.institutions) ? data.institutions : []);
          setCourses(Array.isArray(data?.courses) ? data.courses : []);
        } else {
          setDocuments([]);
          setInstitutions([]);
          setCourses([]);
        }
      } catch (err) {
        console.error("Failed to load catalogue:", err);
        setDocuments([]);
        setInstitutions([]);
        setCourses([]);
      } finally {
        setLoading(false);
      }
    }
    loadCatalogue();
  }, []);

  const filteredDocs = useMemo(() => {
    let list = [...documents];

    if (selectedInstitution !== "all") {
      list = list.filter((d) => d.institutionId === selectedInstitution);
    }
    if (selectedCourse !== "all") {
      list = list.filter((d) => d.courseUnitId === selectedCourse);
    }
    if (selectedType !== "all") {
      list = list.filter((d) => d.documentType === selectedType);
    }
    list = list.filter((d) => (d.priceUGX ?? 0) <= maxPrice);

    let searchScores: Map<string, number> | null = null;
    if (searchQuery.trim()) {
      searchScores = new Map();
      const scored: EnrichedDoc[] = [];
      for (const doc of list) {
        const score = scorePublicationMatch(doc, searchQuery);
        if (score > 0) {
          searchScores.set(doc.id, score);
          scored.push(doc);
        }
      }
      list = scored;
    }

    if (sortBy === "price_asc") {
      list.sort((a, b) => (a.priceUGX ?? 0) - (b.priceUGX ?? 0));
    } else if (sortBy === "price_desc") {
      list.sort((a, b) => (b.priceUGX ?? 0) - (a.priceUGX ?? 0));
    } else if (sortBy === "sales") {
      list.sort((a, b) => (b.salesCount ?? 0) - (a.salesCount ?? 0));
    } else if (searchScores) {
      list.sort((a, b) => (searchScores!.get(b.id) ?? 0) - (searchScores!.get(a.id) ?? 0));
    } else if (prioritizeAcademicProfile && studentSession) {
      const studentUnits = studentSession.courseUnits || [];
      const studentInst = studentSession.institutionId;

      list.sort((a, b) => {
        const aUnitMatch = studentUnits.some((u) => a.courseCode.toLowerCase().includes(u.toLowerCase())) ? 3 : 0;
        const bUnitMatch = studentUnits.some((u) => b.courseCode.toLowerCase().includes(u.toLowerCase())) ? 3 : 0;
        const aInstMatch = studentInst && a.institutionId === studentInst ? 1 : 0;
        const bInstMatch = studentInst && b.institutionId === studentInst ? 1 : 0;
        return (bUnitMatch + bInstMatch) - (aUnitMatch + aInstMatch);
      });
    }

    return list;
  }, [
    documents,
    selectedInstitution,
    selectedCourse,
    selectedType,
    maxPrice,
    searchQuery,
    prioritizeAcademicProfile,
    studentSession,
    sortBy,
  ]);

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedInstitution("all");
    setSelectedCourse("all");
    setSelectedType("all");
    setMaxPrice(100000);
    setSortBy("relevant");
  };

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      {/* Easy Exit Navigation */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href={
            userRole === "lecturer"
              ? "/lecturer/dashboard"
              : userRole === "admin" || userRole === "co_admin"
                ? "/admin/dashboard"
                : userRole === "student"
                  ? "/student/dashboard"
                  : "/"
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition shadow-2xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{userRole ? "Back to Dashboard" : "Back to Home"}</span>
        </Link>
      </div>

      {/* Hero Header */}
      <div className="rounded-2xl bg-sky-600 dark:bg-sky-900 text-white p-6 md:p-10 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6 border border-sky-500/30">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight">
            Explore Academic Study Materials
          </h1>
          <p className="text-xs md:text-sm text-sky-100 leading-relaxed">
            Lecture notes, past paper guides, and revision handbooks from verified lecturers and tutors. Preview sample pages before unlocking.
          </p>
        </div>

        {/* Academic Profile Priority Pill (ONLY for logged-in students with saved profile) */}
        {studentSession && studentSession.courseUnits && studentSession.courseUnits.length > 0 && (
          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4 sm:p-5 flex items-center justify-between gap-4 max-w-md">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500 text-white">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div className="text-xs">
                <span className="block font-bold text-white">Your Course Units</span>
                <span className="text-sky-100">
                  {studentSession.institutionName || "Saved Institute"} •{" "}
                  {studentSession.courseUnits.join(", ")}
                </span>
              </div>
            </div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-orange-200 cursor-pointer bg-white/10 px-3 py-1.5 rounded-lg border border-white/15">
              <input
                type="checkbox"
                checked={prioritizeAcademicProfile}
                onChange={(e) => setPrioritizeAcademicProfile(e.target.checked)}
                className="rounded"
              />
              Priority
            </label>
          </div>
        )}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="glass-card rounded-2xl p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          {/* Search Box */}
          <div className="md:col-span-5 relative">
            <label htmlFor="catalogue-search" className="sr-only">
              Search study materials by title, subject, or lecturer
            </label>
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <input
              id="catalogue-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, subject, or lecturer..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition"
            />
          </div>

          {/* Institution Filter Dropdown (Plain text filter, no logos/claims) */}
          <div className="md:col-span-2">
            <label htmlFor="catalogue-institution" className="sr-only">
              Filter by Institution
            </label>
            <select
              id="catalogue-institution"
              value={selectedInstitution}
              onChange={(e) => setSelectedInstitution(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 px-3 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-sky-600"
            >
              <option value="all">Filter by Institution</option>
              <optgroup label="Universities">
                {(institutions || [])
                  .filter((i: any) => !i.category || i.category === "university")
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.shortCode} — {i.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Vocational &amp; Technical">
                {(institutions || [])
                  .filter((i: any) => i.category && i.category !== "university")
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.shortCode} — {i.name}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          {/* Course Unit Filter */}
          <div className="md:col-span-3">
            <label htmlFor="catalogue-course" className="sr-only">
              Filter by Course Unit
            </label>
            <select
              id="catalogue-course"
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 px-3 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-sky-600"
            >
              <option value="all">All Course Units</option>
              {(courses || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Category Filter */}
          <div className="md:col-span-2">
            <label htmlFor="catalogue-format" className="sr-only">
              Filter by Document Format
            </label>
            <select
              id="catalogue-format"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 px-3 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-sky-600"
            >
              <option value="all">All Formats</option>
              <option value="lecture_notes">Lecture Notes</option>
              <option value="past_paper_solution">Past Paper Solutions</option>
              <option value="study_guide">Study Guides</option>
              <option value="lab_manual">Lab Manuals</option>
              <option value="curriculum_summary">Summaries / Sheets</option>
            </select>
          </div>
        </div>

        {/* Bottom Toolbar Row: Price Slider, Sort & Reset */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-3">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <label htmlFor="catalogue-max-price" className="font-semibold text-slate-700 dark:text-slate-200">
              Max Price: <strong>{formatUGX(maxPrice)}</strong>
            </label>
            <input
              id="catalogue-max-price"
              type="range"
              min={1000}
              max={50000}
              step={1000}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-32 sm:w-44 accent-sky-600"
            />
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="catalogue-sort" className="text-slate-600 dark:text-slate-300 font-medium">
              Sort by:
            </label>
            <select
              id="catalogue-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="relevant">Course Relevance</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="sales">Most Popular</option>
            </select>

            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* View Switcher: Study Materials vs Course Unit Directory */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode("cards")}
            aria-pressed={viewMode === "cards"}
            className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${viewMode === "cards"
              ? "bg-sky-700 text-white shadow-sky-soft"
              : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700"
              }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>All Study Materials ({filteredDocs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("directory")}
            aria-pressed={viewMode === "directory"}
            className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${viewMode === "directory"
              ? "bg-sky-700 text-white shadow-sky-soft"
              : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700"
              }`}
          >
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            <span>Course Unit Directory</span>
          </button>
        </div>

        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          Showing {filteredDocs.length} of {documents.length} publications
        </span>
      </div>

      {/* Course Unit Directory Mode */}
      {viewMode === "directory" ? (
        <div className="space-y-6">
          <div className="glass-card rounded-3xl p-6 shadow-sm space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Course Unit Directory
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Browse lecture notes and study guides organized by course unit
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(courses || []).map((course) => {
                const count = documents.filter(
                  (d) => d.courseUnitId === course.id || d.courseCode === course.code
                ).length;
                const inst = institutions.find((i) => i.id === course.institutionId);

                return (
                  <div
                    key={course.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 p-5 space-y-3 hover:border-sky-500 transition shadow-sm flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs px-2.5 py-1 rounded bg-sky-600 text-white truncate max-w-[70%]">
                          {course.name}
                        </span>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800">
                          {inst?.shortCode || "UG"}
                        </span>
                      </div>
                      <h4 className="font-extrabold text-slate-900 dark:text-white text-sm leading-snug">
                        {course.name}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {inst?.name || "Institution"}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-300 font-semibold">
                        {count} {count === 1 ? "publication" : "publications"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCourse(course.id);
                          setViewMode("cards");
                        }}
                        className="font-bold text-sky-600 dark:text-sky-400 hover:underline"
                      >
                        Explore Notes →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="glass-card rounded-2xl p-5 space-y-4">
              <div className="flex justify-between">
                <div className="h-6 w-28 rounded-md skeleton-shimmer" />
                <div className="h-6 w-20 rounded-md skeleton-shimmer" />
              </div>
              <div className="h-5 w-3/4 rounded-md skeleton-shimmer" />
              <div className="h-12 w-full rounded-md skeleton-shimmer" />
              <div className="h-9 w-full rounded-xl skeleton-shimmer" />
            </div>
          ))}
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="glass-card rounded-3xl p-8 md:p-12 text-center space-y-4 max-w-xl mx-auto shadow-sm">
          <div className="h-12 w-12 rounded-2xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto">
            <BookOpen className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              No publications found
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-normal">
              No study notes matched your search criteria. Try clearing your filters or searching for another course unit or topic.
            </p>
          </div>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 px-5 py-2.5 text-xs font-bold text-white transition shadow-sm"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Filters</span>
            </button>
            {userRole === "lecturer" ? (
              <Link
                href="/lecturer/dashboard?tab=publish"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-5 py-2.5 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
              >
                <CheckCircle2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Publish Study Material</span>
              </Link>
            ) : (
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-5 py-2.5 text-xs font-bold text-slate-800 dark:text-slate-200 transition"
              >
                <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Request Course Material</span>
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredDocs.map((doc) => {
            const isMatch =
              prioritizeAcademicProfile &&
              studentSession?.courseUnits &&
              studentSession.courseUnits.some((u) =>
                doc.courseCode.toLowerCase().includes(u.toLowerCase())
              );

            return (
              <div
                key={doc.id}
                className={`glass-card flex flex-col justify-between rounded-2xl p-5 shadow-sm hover:shadow-md transition-all space-y-4 ${isMatch ? "border-orange-500 ring-2 ring-orange-500/20" : ""
                  }`}
              >
                <div className="space-y-3">
                  {/* Top Row: Subject Badge & Prominent Price */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-sky-50 dark:bg-sky-950/50 px-2.5 py-1 text-xs font-bold text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                      {(() => {
                        const u = (doc.courseCode || "").toUpperCase();
                        if (u.includes("CSC") || u.includes("COMP")) return "Computer Science";
                        if (u.includes("BSSE") || u.includes("SOFT")) return "Software Engineering";
                        if (u.includes("BIT") || u.includes("INFO")) return "Information Technology";
                        if (u.includes("BBA") || u.includes("BUS")) return "Business Administration";
                        if (u.includes("ACC") || u.includes("FIN")) return "Accounting & Finance";
                        if (u.includes("LAW") || u.includes("LLB")) return "Law & Legal Studies";
                        if (u.includes("MEC") || u.includes("ENG")) return "Engineering";
                        return doc.title.slice(0, 24);
                      })()}
                    </span>
                    <span className="text-base font-bold text-orange-600 dark:text-orange-400">
                      {doc.priceUGX === 0 ? "Free" : formatUGX(doc.priceUGX)}
                    </span>
                  </div>

                  {isMatch && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-800 px-3 py-0.5 text-xs font-bold text-orange-700 dark:text-orange-300">
                      <Sparkles className="h-3 w-3 text-orange-500" />
                      Matched to Your Enrolled Course
                    </div>
                  )}

                  {/* Title */}
                  <Link href={`/catalogue/${doc.id}`} className="block group">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition line-clamp-2 leading-snug">
                      {doc.title}
                    </h2>
                  </Link>

                  {/* Lecturer Name directly under Title */}
                  <div className="text-xs text-slate-600 dark:text-slate-400 font-medium truncate">
                    By {doc.lecturerName}
                  </div>

                  {/* Description snippet */}
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed font-normal">
                    {doc.description}
                  </p>

                  {/* Document Type Badge & Topics */}
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <span className="rounded-md bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 px-2 py-0.5 text-xs font-bold text-sky-700 dark:text-sky-300">
                      {DOCUMENT_TYPE_LABELS[doc.documentType] || doc.documentType}
                    </span>
                    {(doc.topics || []).slice(0, 2).map((t) => (
                      <span
                        key={t}
                        className="rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-xs text-slate-600 dark:text-slate-300 font-normal"
                      >
                        {t}
                      </span>
                    ))}
                  </div>

                  {/* Page Count & Institution */}
                  <div className="flex items-center gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400 font-normal">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{doc.institutionShortCode}</span>
                    <span>•</span>
                    <span>{doc.pageCount} pages</span>
                    {Array.isArray(doc.allowedPreviewPages) && doc.allowedPreviewPages.length > 0 && (
                      <>
                        <span>•</span>
                        <Link
                          href={`/catalogue/${doc.id}#preview`}
                          className="font-bold text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          Preview sample
                        </Link>
                      </>
                    )}
                  </div>
                </div>

                {/* Card Action Row */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <Link
                    href={`/catalogue/${doc.id}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-sky-700 active:scale-[0.99] transition"
                  >
                    <FileText className="h-3.5 w-3.5 text-orange-300" />
                    <span>Preview &amp; Buy</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
