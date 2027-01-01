"use client";

import React, { useState } from "react";
import { ShieldCheck, UploadCloud, CheckCircle2, AlertCircle, Clock } from "lucide-react";
import { SEEDED_INSTITUTIONS } from "@/lib/constants/academic";
import { SearchableSelect } from "@/components/common/SearchableSelect";

export function LecturerVerificationCard({
  userId,
  defaultInstitutionId,
  defaultFaculty,
  defaultDepartment,
  defaultTeachingRole,
  defaultCoursesTaught,
  initialStatus,
}: {
  userId?: string;
  defaultInstitutionId?: string;
  defaultFaculty?: string;
  defaultDepartment?: string;
  defaultTeachingRole?: string;
  defaultCoursesTaught?: string[];
  initialStatus?: string;
}) {
  const [institutionId, setInstitutionId] = useState(defaultInstitutionId || "inst-mak");
  const [otherInstName, setOtherInstName] = useState("");
  const [otherInstDistrict, setOtherInstDistrict] = useState("");
  const [otherInstRegion, setOtherInstRegion] = useState<"Central" | "Western" | "Eastern" | "Northern">("Central");
  const [faculty, setFaculty] = useState(defaultFaculty || "");
  const [department, setDepartment] = useState(defaultDepartment || "");
  const [teachingRole, setTeachingRole] = useState(defaultTeachingRole || "Lecturer");
  const [coursesTaught, setCoursesTaught] = useState(
    Array.isArray(defaultCoursesTaught) ? defaultCoursesTaught.join(", ") : ""
  );
  const [staffId, setStaffId] = useState("");
  const [institutionalEmail, setInstitutionalEmail] = useState("");
  const [verificationMethod, setVerificationMethod] = useState<
    "institutional_email" | "staff_id" | "appointment_letter" | "staff_directory" | "manual"
  >("staff_id");
  const [staffDirectoryUrl, setStaffDirectoryUrl] = useState("");
  const [manualVerificationNote, setManualVerificationNote] = useState("");
  const [staffIdFile, setStaffIdFile] = useState<File | null>(null);
  const [appointmentLetterFile, setAppointmentLetterFile] = useState<File | null>(null);

  const [status, setStatus] = useState(initialStatus || "registered");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (submitting || status === "pending_verification" || status === "verified") return;
    const hasEvidence =
      Boolean(staffIdFile) ||
      Boolean(appointmentLetterFile) ||
      (verificationMethod === "staff_id" && staffId.trim().length >= 3) ||
      (verificationMethod === "institutional_email" && institutionalEmail.includes("@")) ||
      (verificationMethod === "staff_directory" && staffDirectoryUrl.trim().startsWith("http")) ||
      (verificationMethod === "manual" && manualVerificationNote.trim().length >= 10);

    if (!hasEvidence) {
      setErrorMsg(
        "Please provide your Staff ID number / card, Institutional Email, Appointment Letter, Staff Directory URL, or Manual Verification details."
      );
      return;
    }

    setSubmitting(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    try {
      let resolvedInstitutionId = institutionId;
      if (institutionId === "__other__") {
        if (!otherInstName.trim() || !otherInstDistrict.trim()) {
          clearTimeout(timeoutId);
          setSubmitting(false);
          setErrorMsg("Please enter the missing institution name and district.");
          return;
        }
        const instRes = await fetch("/api/institutions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: otherInstName.trim(),
            district: otherInstDistrict.trim(),
            region: otherInstRegion,
          }),
          signal: controller.signal,
        });
        const instData = await instRes.json().catch(() => ({}));
        if (instRes.status === 409 && instData?.existingInstitution?.id) {
          resolvedInstitutionId = instData.existingInstitution.id;
        } else if (!instRes.ok || !instData?.institution?.id) {
          clearTimeout(timeoutId);
          setSubmitting(false);
          setErrorMsg(instData?.error || "Could not register the unlisted institution.");
          return;
        } else {
          resolvedInstitutionId = instData.institution.id;
        }
      }

      const formData = new FormData();
      if (userId) formData.append("userId", userId);
      formData.append("role", "lecturer");
      formData.append("institutionId", resolvedInstitutionId);
      formData.append("faculty", faculty.trim());
      formData.append("department", department.trim());
      formData.append("teachingRole", teachingRole.trim());
      formData.append("coursesTaught", coursesTaught.trim());
      formData.append("verificationMethod", verificationMethod);
      if (staffId.trim()) formData.append("staffId", staffId.trim());
      if (institutionalEmail.trim()) formData.append("institutionalEmail", institutionalEmail.trim());
      if (staffDirectoryUrl.trim()) formData.append("staffDirectoryUrl", staffDirectoryUrl.trim());
      if (manualVerificationNote.trim()) formData.append("manualVerificationNote", manualVerificationNote.trim());
      if (staffIdFile) formData.append("staffIdFile", staffIdFile);
      if (appointmentLetterFile) formData.append("appointmentLetterFile", appointmentLetterFile);

      const res = await fetch("/api/auth/verify-account", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        setStatus("pending_verification");
        setSuccessMsg(data.error || "Your verification is already submitted and under review.");
        return;
      }
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Could not submit lecturer verification.");
        return;
      }

      const nextStatus = data.verificationStatus || "pending_verification";
      setStatus(nextStatus);
      const parsedCourses = coursesTaught
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
      try {
        const cached = JSON.parse(localStorage.getItem("somaug_user_session") || "{}");
        localStorage.setItem(
          "somaug_user_session",
          JSON.stringify({
            ...cached,
            institutionId: resolvedInstitutionId,
            faculty: faculty.trim(),
            department: department.trim(),
            teachingRole: teachingRole.trim(),
            coursesTaught: parsedCourses,
            verificationStatus: nextStatus,
          })
        );
        window.dispatchEvent(new Event("somaug-auth-changed"));
      } catch { }
      setSuccessMsg(
        data.message || "Lecturer verification submitted! Taking you to your dashboard..."
      );
      setTimeout(() => {
        if (typeof window !== "undefined") {
          window.location.href = "/lecturer/dashboard?tab=overview";
        }
      }, 900);
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      if (err instanceof Error && err.name === "AbortError") {
        setErrorMsg("Submission timed out. Please refresh to check if your verification was received before retrying.");
      } else {
        setErrorMsg("Network error submitting verification. Your entered details have been kept.");
      }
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
            <span>Lecturer Account Verification</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Verify your academic appointment with your Staff ID card or official appointment letter.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${status === "verified"
            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
            : status === "pending_verification"
              ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
            }`}
        >
          {status === "verified" ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Verified Account</span>
            </>
          ) : status === "pending_verification" ? (
            <>
              <Clock className="h-3.5 w-3.5" />
              <span>Under Review</span>
            </>
          ) : (
            <>
              <AlertCircle className="h-3.5 w-3.5" />
              <span>Not Verified Yet</span>
            </>
          )}
        </span>
      </div>

      {successMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
          {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300 font-medium">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block font-bold text-slate-700 dark:text-slate-200">
              University / Institution *
            </label>
            <SearchableSelect
              ariaLabel="Select University or Institution"
              value={institutionId}
              onChange={(val) => setInstitutionId(val)}
              placeholder="Select institution..."
              searchPlaceholder="Search Ugandan universities & institutes..."
              options={[
                ...SEEDED_INSTITUTIONS.filter(
                  (inst) => inst.accreditationStatus !== "revoked_transitioning"
                ).map((inst) => ({
                  value: inst.id,
                  badge: inst.shortCode,
                  label: inst.name,
                  sublabel: inst.district || inst.location,
                  keywords: `${inst.name} ${inst.shortCode} ${inst.district || ""}`,
                })),
                {
                  value: "__other__",
                  label: "Institution not listed — Submit for verification",
                },
              ]}
            />
            {institutionId === "__other__" && (
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/30 p-3">
                <input
                  type="text"
                  required
                  value={otherInstName}
                  onChange={(e) => setOtherInstName(e.target.value)}
                  placeholder="Official Institution Name *"
                  className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-sky-500"
                />
                <input
                  type="text"
                  required
                  value={otherInstDistrict}
                  onChange={(e) => setOtherInstDistrict(e.target.value)}
                  placeholder="District (e.g. Gulu) *"
                  className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-sky-500"
                />
                <select
                  value={otherInstRegion}
                  onChange={(e) => setOtherInstRegion(e.target.value as "Central" | "Western" | "Eastern" | "Northern")}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-sky-500"
                >
                  <option value="Central">Central</option>
                  <option value="Western">Western</option>
                  <option value="Eastern">Eastern</option>
                  <option value="Northern">Northern</option>
                </select>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-slate-700 dark:text-slate-200">
              Faculty / School *
            </label>
            <input
              type="text"
              required
              value={faculty}
              onChange={(e) => setFaculty(e.target.value)}
              placeholder="e.g. School of Computing & Informatics"
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-slate-700 dark:text-slate-200">
              Department *
            </label>
            <input
              type="text"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g. Department of Software Engineering"
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-slate-700 dark:text-slate-200">
              Academic Position *
            </label>
            <select
              value={teachingRole}
              onChange={(e) => setTeachingRole(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            >
              <option value="Lecturer">Lecturer</option>
              <option value="Senior Lecturer">Senior Lecturer</option>
              <option value="Associate Professor">Associate Professor</option>
              <option value="Professor">Professor</option>
              <option value="Assistant Lecturer">Assistant Lecturer</option>
              <option value="Teaching Assistant / Tutor">Teaching Assistant / Tutor</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-slate-700 dark:text-slate-200">
              Subjects / Course Units Taught *
            </label>
            <input
              type="text"
              required
              value={coursesTaught}
              onChange={(e) => setCoursesTaught(e.target.value)}
              placeholder="e.g. CSC 1100, SWE 2203, CIV 2104"
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-slate-700 dark:text-slate-200">
              Staff ID Number
            </label>
            <input
              type="text"
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              placeholder="e.g. MAK-STAFF-8902"
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white outline-none focus:border-sky-500 font-mono"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block font-bold text-slate-700 dark:text-slate-200">
            Verification Method *
          </label>
          <select
            value={verificationMethod}
            onChange={(e) =>
              setVerificationMethod(
                e.target.value as
                  | "institutional_email"
                  | "staff_id"
                  | "appointment_letter"
                  | "staff_directory"
                  | "manual"
              )
            }
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white outline-none focus:border-sky-500 font-medium"
          >
            <option value="institutional_email">Institutional Email (.ac.ug / official domain)</option>
            <option value="staff_id">Staff Identification Card (Optional)</option>
            <option value="appointment_letter">Appointment Letter / Employment Confirmation</option>
            <option value="staff_directory">Official University Staff Directory Link</option>
            <option value="manual">Manual Verification Request</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="block font-bold text-slate-700 dark:text-slate-200">
            Institutional Email {verificationMethod === "institutional_email" ? "*" : "(Optional)"}
          </label>
          <input
            type="email"
            required={verificationMethod === "institutional_email"}
            value={institutionalEmail}
            onChange={(e) => setInstitutionalEmail(e.target.value)}
            placeholder="e.g. name@cis.mak.ac.ug"
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white outline-none focus:border-sky-500"
          />
        </div>

        {verificationMethod === "staff_directory" && (
          <div className="space-y-1">
            <label className="block font-bold text-slate-700 dark:text-slate-200">
              Official Staff Directory URL *
            </label>
            <input
              type="url"
              required
              value={staffDirectoryUrl}
              onChange={(e) => setStaffDirectoryUrl(e.target.value)}
              placeholder="https://mak.ac.ug/staff/your-profile"
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>
        )}

        {verificationMethod === "manual" && (
          <div className="space-y-1">
            <label className="block font-bold text-slate-700 dark:text-slate-200">
              Manual Verification Details *
            </label>
            <textarea
              required
              rows={2}
              value={manualVerificationNote}
              onChange={(e) => setManualVerificationNote(e.target.value)}
              placeholder="Provide your department head contact, timetable reference, or explain how we can verify your teaching role."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 p-4 text-center cursor-pointer hover:border-sky-400 transition">
            <UploadCloud className="h-5 w-5 text-sky-600 dark:text-sky-400 mb-1" />
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {staffIdFile ? staffIdFile.name : "Staff ID Card (Optional)"}
            </span>
            <span className="text-[11px] text-slate-500">PDF, JPG, or PNG</span>
            <input
              type="file"
              accept=".pdf,image/*"
              className="hidden"
              onChange={(e) => setStaffIdFile(e.target.files?.[0] || null)}
            />
          </label>

          <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 p-4 text-center cursor-pointer hover:border-sky-400 transition">
            <UploadCloud className="h-5 w-5 text-orange-500 mb-1" />
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {appointmentLetterFile
                ? appointmentLetterFile.name
                : "Appointment Letter (Optional Alternative)"}
            </span>
            <span className="text-[11px] text-slate-500">PDF, JPG, or PNG</span>
            <input
              type="file"
              accept=".pdf,image/*"
              className="hidden"
              onChange={(e) => setAppointmentLetterFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300 font-medium">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div role="status" className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
            {successMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || status === "pending_verification" || status === "verified"}
          className="w-full sm:w-auto rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 px-6 py-2.5 text-xs font-bold text-white transition shadow-xs"
        >
          {submitting
            ? "Submitting Verification..."
            : status === "pending_verification"
              ? "Verification Under Review"
              : status === "verified"
                ? "Verified"
                : "Submit Lecturer Verification"}
        </button>
      </form>
    </div>
  );
}
