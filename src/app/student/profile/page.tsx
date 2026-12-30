"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  Building2,
  BookOpen,
  CheckCircle2,
  ArrowRight,
  History,
  Plus,
  X,
  Camera,
  User,
} from "lucide-react";
import {
  getInstitutionName,
  getProgrammeName,
  SEEDED_INSTITUTIONS,
  SEEDED_PROGRAMMES,
} from "@/lib/constants/academic";
import { compressProfileImage } from "@/lib/utils";
import { StudentVerificationCard } from "@/components/verification/StudentVerificationCard";
import { SuccessRingCheck } from "@/components/common/success-ring-check";

export default function StudentAcademicProfilePage() {
  const router = useRouter();
  const [studentId, setStudentId] = useState<string>("");
  const [verificationStatus, setVerificationStatus] = useState<string>("registered");
  const [studentName, setStudentName] = useState("Student");
  const [institution, setInstitution] = useState("inst-mak");
  const [programme, setProgramme] = useState("prog-bsse");
  const [academicYear, setAcademicYear] = useState(2);
  const [semester, setSemester] = useState(1);
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [customCourseInput, setCustomCourseInput] = useState("");
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState<"details" | "verification" | "history">("details");
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    if (tab === "verification" || tab === "history" || tab === "details") {
      setProfileTab(tab);
    }
  }, []);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressProfileImage(file);
      setAvatarUrl(compressed);
    } catch {
      setSavedMessage("Could not process profile photo.");
    }
  };

  useEffect(() => {
    // 1. Synchronously populate from cached user session
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        if (u.id) setStudentId(u.id);
        if (u.verificationStatus) setVerificationStatus(u.verificationStatus);
        if (u.fullName) setStudentName(u.fullName);
        if (u.institutionId) setInstitution(u.institutionId);
        if (u.programmeId) setProgramme(u.programmeId);
        if (u.academicYear) setAcademicYear(Number(u.academicYear));
        if (u.semester) setSemester(Number(u.semester));
        if (u.avatarUrl) setAvatarUrl(u.avatarUrl);
        if (Array.isArray(u.activeCourseUnits) && u.activeCourseUnits.length > 0) {
          setSelectedCourses(u.activeCourseUnits);
        } else if (Array.isArray(u.selectedCourses) && u.selectedCourses.length > 0) {
          setSelectedCourses(u.selectedCourses);
        }
      }
    } catch { }

    async function fetchDatabaseProfile() {
      try {
        const res = await fetch("/api/auth/profile");
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data?.user) {
            const u = data.user;
            if (u.fullName) setStudentName(u.fullName);
            if (u.institutionId) setInstitution(u.institutionId);
            if (u.programmeId) setProgramme(u.programmeId);
            if (u.academicYear) setAcademicYear(Number(u.academicYear));
            if (u.semester) setSemester(Number(u.semester));
            if (u.avatarUrl) setAvatarUrl(u.avatarUrl);
            if (Array.isArray(u.activeCourseUnits)) {
              setSelectedCourses(u.activeCourseUnits);
            }
            return;
          }
        }
      } catch (err) {
        console.warn("Could not fetch remote profile:", err);
      }
    }

    fetchDatabaseProfile();
  }, []);

  const handleAddCourseUnit = () => {
    const trimmed = customCourseInput.trim();
    if (trimmed && !selectedCourses.includes(trimmed)) {
      setSelectedCourses([...selectedCourses, trimmed]);
      setCustomCourseInput("");
    }
  };

  const removeCourse = (unit: string) => {
    setSelectedCourses(selectedCourses.filter((c) => c !== unit));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMessage(null);

    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: studentName,
          institutionId: institution,
          programmeId: programme,
          academicYear,
          semester,
          activeCourseUnits: selectedCourses,
          avatarUrl: avatarUrl || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setSavedMessage(data.error || "Could not save changes.");
        return;
      }

      // Sync local cache
      const cached = localStorage.getItem("somaug_user_session");
      const current = cached ? JSON.parse(cached) : {};
      const updated = {
        ...current,
        fullName: studentName,
        institutionId: institution,
        institutionName: getInstitutionName(institution),
        programmeId: programme,
        programme: getProgrammeName(programme),
        academicYear,
        semester,
        selectedCourses,
        activeCourseUnits: selectedCourses,
        avatarUrl: avatarUrl || current.avatarUrl,
      };
      localStorage.setItem("somaug_user_session", JSON.stringify(updated));

      setSavedMessage("Saved");
      setTimeout(() => {
        router.push("/student/dashboard");
      }, 750);
    } catch {
      setSavedMessage("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 space-y-8 max-w-4xl">
      <div className="rounded-2xl bg-sky-600 dark:bg-sky-900 text-white p-6 md:p-8 shadow-sm border border-sky-500/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-full bg-white/15 border-2 border-white/40 flex items-center justify-center overflow-hidden shrink-0">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt={studentName} className="h-full w-full object-cover" />
              ) : (
                <User className="h-8 w-8 text-white" />
              )}
            </div>
            <div className="space-y-1">
              <h1 className="text-xl md:text-2xl font-black">
                {studentName}
              </h1>
            </div>
          </div>
        </div>
      </div>

      {/* Profile Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setProfileTab("details")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition ${profileTab === "details"
              ? "bg-sky-600 text-white shadow-xs"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-sky-400"
            }`}
        >
          Academic Profile
        </button>
        <button
          type="button"
          onClick={() => setProfileTab("verification")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${profileTab === "verification"
              ? "bg-sky-600 text-white shadow-xs"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-sky-400"
            }`}
        >
          <span>Account Verification</span>
          {verificationStatus !== "verified" && (
            <span className="h-2 w-2 rounded-full bg-amber-400" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setProfileTab("history")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition ${profileTab === "history"
              ? "bg-sky-600 text-white shadow-xs"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-sky-400"
            }`}
        >
          Academic History
        </button>
      </div>

      <div className="max-w-3xl">
        {profileTab === "details" && (
          <div className="glass-card rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Building2 className="h-5 w-5 text-orange-500" />
              <span>Profile Photo &amp; Academic Details</span>
            </h2>

            <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
              {/* Profile Photo Upload */}
              <div className="flex items-center gap-4 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <div
                  onClick={() => avatarInputRef.current?.click()}
                  className="h-14 w-14 rounded-full bg-sky-100 dark:bg-sky-900 border-2 border-sky-300 dark:border-sky-700 flex items-center justify-center overflow-hidden cursor-pointer shrink-0"
                >
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarUrl} alt="Profile preview" className="h-full w-full object-cover" />
                  ) : (
                    <Camera className="h-6 w-6 text-sky-600 dark:text-sky-400" />
                  )}
                </div>
                <div className="space-y-1">
                  <span className="block font-bold text-slate-900 dark:text-white">Profile Photo</span>
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 text-white px-3 py-1.5 text-[11px] font-bold transition shadow-xs"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{avatarUrl ? "Change Photo" : "Upload Photo"}</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    University / Institution
                  </label>
                  <select
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white dark:bg-slate-900 px-3 py-2.5 font-medium"
                  >
                    <optgroup label="Universities">
                      {SEEDED_INSTITUTIONS.filter(
                        (i) => i.accreditationStatus !== "revoked_transitioning" && i.category === "university"
                      ).map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.shortCode}){i.district ? ` — ${i.district}` : ""}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Other Degree-Awarding Institutions">
                      {SEEDED_INSTITUTIONS.filter(
                        (i) => i.accreditationStatus !== "revoked_transitioning" && i.category === "odai"
                      ).map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.shortCode}){i.district ? ` — ${i.district}` : ""}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Colleges, Technical &amp; Vocational Institutes">
                      {SEEDED_INSTITUTIONS.filter(
                        (i) =>
                          i.accreditationStatus !== "revoked_transitioning" &&
                          i.category !== "university" &&
                          i.category !== "odai"
                      ).map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.shortCode}){i.district ? ` — ${i.district}` : ""}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Programme (Certificate / Diploma / Degree / Masters)
                  </label>
                  <input
                    type="text"
                    list="academic-programmes-list"
                    value={programme}
                    onChange={(e) => setProgramme(e.target.value)}
                    placeholder="Select or type your programme..."
                    className="w-full rounded-lg border border-slate-300 bg-white dark:bg-slate-900 px-3 py-2.5 font-medium"
                  />
                  <datalist id="academic-programmes-list">
                    {SEEDED_PROGRAMMES.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.code} • {p.degreeLevel}
                      </option>
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Academic Year
                  </label>
                  <select
                    value={academicYear}
                    onChange={(e) => setAcademicYear(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white dark:bg-slate-900 px-3 py-2.5 font-medium"
                  >
                    {[1, 2, 3, 4, 5].map((y) => (
                      <option key={y} value={y}>
                        Year {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Semester / Term
                  </label>
                  <select
                    value={semester}
                    onChange={(e) => setSemester(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white dark:bg-slate-900 px-3 py-2.5 font-medium"
                  >
                    <option value={1}>Semester I</option>
                    <option value={2}>Semester II</option>
                    <option value={3}>Recess / Term III</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Active Course Units (Enrolled Semester Units)
                  </label>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Type your current course units in words to prioritize matching notes and past papers.
                  </p>

                  {/* Course Unit Input Form */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customCourseInput}
                      onChange={(e) => setCustomCourseInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCourseUnit();
                        }
                      }}
                      placeholder="Type course unit (e.g. Data Structures, Constitutional Law)..."
                      className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-semibold focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCourseUnit}
                      disabled={!customCourseInput.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white px-4 py-2.5 text-xs font-bold transition shadow-xs shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Unit</span>
                    </button>
                  </div>
                </div>

                {/* Active Enrolled Course Unit Badges */}
                <div className="space-y-1.5 pt-1">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                    Your Enrolled Course Units ({selectedCourses.length}):
                  </span>
                  {selectedCourses.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">
                      No course units added yet. Type your own course units above.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {selectedCourses.map((unit) => (
                        <span
                          key={unit}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 text-white px-3 py-1.5 text-xs font-bold shadow-xs"
                        >
                          <span>{unit}</span>
                          <button
                            type="button"
                            onClick={() => removeCourse(unit)}
                            className="p-0.5 rounded-full hover:bg-white/20 text-sky-100 hover:text-white transition"
                            title={`Remove ${unit}`}
                            aria-label={`Remove ${unit}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {savedMessage && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3 text-emerald-900 dark:text-emerald-200 font-bold flex items-center gap-2.5">
                  <SuccessRingCheck size="sm" />
                  <span>{savedMessage}</span>
                </div>
              )}

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white transition shadow-xs"
                >
                  {saving ? "Saving..." : "Save Academic Profile"}
                </button>
                <Link
                  href="/catalogue"
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Explore Catalogue →
                </Link>
              </div>
            </form>
          </div>
        )}

        {/* Student Account Verification */}
        {profileTab === "verification" && (
          <StudentVerificationCard
            key={studentId || "student-verify"}
            userId={studentId}
            defaultInstitutionId={institution}
            defaultProgrammeId={programme}
            defaultYear={academicYear}
            initialStatus={verificationStatus}
          />
        )}

        {/* Preserved Academic History Card */}
        {profileTab === "history" && (
          <div className="glass-card rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="h-4 w-4 text-amber-600" />
              <span>Preserved Academic History</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Your previous semesters are preserved so you can always revisit foundational course
              materials and past examination guides.
            </p>

            <div className="space-y-3 pt-2 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                <span className="font-bold text-slate-900 dark:text-white block">
                  Year 2, Semester I (Current — 2026/2027)
                </span>
                <span className="text-slate-600 dark:text-slate-400 block">
                  Makerere University • Software Engineering • Data Structures, Software Architecture
                </span>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                <span className="font-bold text-slate-800 block">
                  Year 1, Semester II (Completed — 2025/2026)
                </span>
                <span className="text-slate-500 block">
                  Makerere University • Software Engineering • Programming Fundamentals, Discrete Mathematics
                </span>
                <Link
                  href="/catalogue"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:underline pt-1"
                >
                  <BookOpen className="h-3 w-3" />
                  View Year 1 Materials
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Account Settings: Delete Account */}
        <div className="rounded-2xl bg-red-50/70 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="font-bold text-red-900 dark:text-red-300 block">
                Delete Account
              </span>
              <span className="text-red-700 dark:text-red-400">
                Permanently delete your student account and sign out.
              </span>
            </div>
            {!showDeleteConfirm && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="rounded-xl bg-red-600 hover:bg-red-700 text-white px-4 py-2 font-bold transition shrink-0"
              >
                Delete Account
              </button>
            )}
          </div>

          {showDeleteConfirm && (
            <div className="space-y-2.5 pt-2 border-t border-red-200 dark:border-red-900/50">
              {deleteError && (
                <div className="font-bold text-red-700 dark:text-red-300">{deleteError}</div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={deleteConfirmInput}
                  onChange={(e) => setDeleteConfirmInput(e.target.value)}
                  placeholder='Type "DELETE" to confirm'
                  className="h-9 rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-900 dark:text-white outline-none"
                />
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={async () => {
                    if (deleteConfirmInput.trim().toUpperCase() !== "DELETE") {
                      setDeleteError('Type "DELETE" to confirm.');
                      return;
                    }
                    setDeletingAccount(true);
                    setDeleteError(null);
                    try {
                      const res = await fetch("/api/auth/account", { method: "DELETE" });
                      const d = await res.json().catch(() => ({}));
                      if (!res.ok || !d.success) {
                        setDeleteError(d.error || "Failed to delete account.");
                        return;
                      }
                      localStorage.removeItem("somaug_user_session");
                      window.location.replace("/sign-in");
                    } catch {
                      setDeleteError("Network error while deleting account.");
                    } finally {
                      setDeletingAccount(false);
                    }
                  }}
                  className="h-9 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white px-4 font-bold transition"
                >
                  {deletingAccount ? "Deleting..." : "Confirm Delete"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeleteConfirmInput("");
                    setDeleteError(null);
                  }}
                  className="h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 font-bold text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
