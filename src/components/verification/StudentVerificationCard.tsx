"use client";

import React, { useState } from "react";
import { ShieldCheck, UploadCloud, CheckCircle2, AlertCircle, Clock } from "lucide-react";
import { getProgrammeName } from "@/lib/constants/academic";

export function StudentVerificationCard({
  userId,
  defaultInstitutionId,
  defaultProgrammeId,
  defaultYear,
  initialStatus,
}: {
  userId?: string;
  defaultInstitutionId?: string;
  defaultProgrammeId?: string;
  defaultYear?: number;
  initialStatus?: string;
}) {
  const [institutionId, setInstitutionId] = useState(defaultInstitutionId || "inst-mak");
  const [faculty, setFaculty] = useState("");
  const [department, setDepartment] = useState("");
  const [programmeId, setProgrammeId] = useState(
    defaultProgrammeId ? getProgrammeName(defaultProgrammeId) : "Bachelor of Science in Software Engineering"
  );
  const [academicYear, setAcademicYear] = useState<number>(defaultYear || 2);
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [studentIdFile, setStudentIdFile] = useState<File | null>(null);
  const [admissionLetterFile, setAdmissionLetterFile] = useState<File | null>(null);

  const [status, setStatus] = useState(initialStatus || "registered");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!studentIdFile && !admissionLetterFile) {
      setErrorMsg(
        "Please upload your Student ID card (or your Admission letter as alternative evidence)."
      );
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      if (userId) formData.append("userId", userId);
      formData.append("role", "student");
      formData.append("institutionId", institutionId);
      formData.append("faculty", faculty.trim());
      formData.append("department", department.trim());
      formData.append("programmeId", programmeId);
      formData.append("academicYear", String(academicYear));
      formData.append("registrationNumber", registrationNumber.trim());
      if (studentIdFile) formData.append("studentIdFile", studentIdFile);
      if (admissionLetterFile) formData.append("admissionLetterFile", admissionLetterFile);

      const res = await fetch("/api/auth/verify-account", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Could not submit verification.");
        return;
      }

      const nextStatus = data.verificationStatus || "pending_verification";
      setStatus(nextStatus);
      try {
        const cached = JSON.parse(localStorage.getItem("somaug_user_session") || "{}");
        localStorage.setItem(
          "somaug_user_session",
          JSON.stringify({ ...cached, verificationStatus: nextStatus })
        );
      } catch { }
      setSuccessMsg(
        data.message || "Student verification submitted and is now under review."
      );
    } catch {
      setErrorMsg("Network error submitting verification.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="glass-card rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <span>Student Account Verification</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Verify your university enrollment with your registration number and Student ID card.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
            status === "verified"
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              : status === "pending_verification"
              ? "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          {status === "verified" ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <Clock className="h-3.5 w-3.5" />
          )}
          <span>
            {status === "verified"
              ? "Verified Student"
              : status === "pending_verification"
              ? "Verification In Review"
              : "Not Verified Yet"}
          </span>
        </span>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs font-semibold text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              University / Institution *
            </label>
            <select
              value={institutionId}
              onChange={(e) => setInstitutionId(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            >
              <option value="inst-mak">Makerere University (MAK)</option>
              <option value="inst-kyu">Kyambogo University (KYU)</option>
              <option value="inst-must">Mbarara University of Science &amp; Tech (MUST)</option>
              <option value="inst-ucu">Uganda Christian University (UCU)</option>
              <option value="inst-mubs">Makerere University Business School (MUBS)</option>
              <option value="inst-uict">Uganda Institute of ICT (UICT)</option>
              <option value="inst-bribte">Buganda Royal Institute (BRIBTE)</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Faculty / School *
            </label>
            <input
              type="text"
              required
              value={faculty}
              onChange={(e) => setFaculty(e.target.value)}
              placeholder="e.g. School of Computing & Informatics"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Department *
            </label>
            <input
              type="text"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g. Department of Software Engineering"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Course / Programme *
            </label>
            <input
              type="text"
              required
              value={programmeId}
              onChange={(e) => setProgrammeId(e.target.value)}
              placeholder="e.g. Bachelor of Software Engineering"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Year of Study *
            </label>
            <select
              value={academicYear}
              onChange={(e) => setAcademicYear(Number(e.target.value))}
              required
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            >
              <option value={1}>Year 1</option>
              <option value={2}>Year 2</option>
              <option value={3}>Year 3</option>
              <option value={4}>Year 4</option>
              <option value={5}>Year 5</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              Registration / Student Number *
            </label>
            <input
              type="text"
              required
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="e.g. 23/U/12345/PS"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 font-mono text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <label className="rounded-xl border border-dashed border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/30 p-4 flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer hover:bg-sky-50 dark:hover:bg-sky-950/50 transition">
            <UploadCloud className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <span className="font-bold text-slate-800 dark:text-slate-200">
              Student ID Card Upload *
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {studentIdFile ? studentIdFile.name : "PDF, JPG, or PNG"}
            </span>
            <input
              type="file"
              accept=".pdf,image/*"
              onChange={(e) => setStudentIdFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>

          <label className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition">
            <UploadCloud className="h-5 w-5 text-orange-500" />
            <span className="font-bold text-slate-800 dark:text-slate-200">
              Admission Letter (Alternative Evidence)
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {admissionLetterFile
                ? admissionLetterFile.name
                : "Required if Student ID card is unavailable"}
            </span>
            <input
              type="file"
              accept=".pdf,image/*"
              onChange={(e) => setAdmissionLetterFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white transition shadow-xs"
        >
          {submitting ? "Submitting Verification..." : "Submit Student Verification"}
        </button>
      </form>
    </div>
  );
}
