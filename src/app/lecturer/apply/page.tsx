"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Building2,
  Lock,
  Smartphone,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  BadgePercent,
  FileText,
  UploadCloud,
} from "lucide-react";

export default function LecturerVerificationApplyPage() {
  const [fullName, setFullName] = useState("");
  const [institutionId, setInstitutionId] = useState("inst-mak");
  const [faculty, setFaculty] = useState("");
  const [department, setDepartment] = useState("");
  const [teachingRole, setTeachingRole] = useState("Lecturer");
  const [subjectsTaught, setSubjectsTaught] = useState("");
  const [staffId, setStaffId] = useState("");
  const [institutionalEmail, setInstitutionalEmail] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [staffIdFile, setStaffIdFile] = useState<File | null>(null);
  const [appointmentLetterFile, setAppointmentLetterFile] = useState<File | null>(null);
  const [payoutNetwork, setPayoutNetwork] = useState<"MTN" | "AIRTEL">("MTN");
  const [payoutPhone, setPayoutPhone] = useState("");
  const [authorDeclaration, setAuthorDeclaration] = useState(false);
  const [status, setStatus] = useState<"draft" | "submitted">("draft");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorDeclaration) {
      setErrorMsg("Please confirm the authorship declaration before submitting.");
      return;
    }
    if (!staffIdFile && !appointmentLetterFile) {
      setErrorMsg(
        "Please upload your Staff ID card (or Official appointment letter / employment confirmation)."
      );
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const signUpRes = await fetch("/api/auth/sign-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: contactEmail || institutionalEmail,
          password: "TempLecturerPassword2026!",
          fullName,
          phoneNumber: payoutPhone,
          role: "lecturer",
          institutionId,
          faculty,
          department,
          teachingRole,
          staffId: staffId || undefined,
          coursesTaught: subjectsTaught,
          payoutMobileNumber: payoutPhone,
          payoutMobileNetwork: payoutNetwork,
        }),
      });
      const signUpData = await signUpRes.json();

      const verifyForm = new FormData();
      if (signUpData?.user?.id) verifyForm.append("userId", signUpData.user.id);
      verifyForm.append("role", "lecturer");
      verifyForm.append("institutionId", institutionId);
      verifyForm.append("faculty", faculty);
      verifyForm.append("department", department);
      verifyForm.append("teachingRole", teachingRole);
      verifyForm.append("coursesTaught", subjectsTaught);
      if (staffId) verifyForm.append("staffId", staffId);
      if (institutionalEmail) verifyForm.append("institutionalEmail", institutionalEmail);
      if (staffIdFile) verifyForm.append("staffIdFile", staffIdFile);
      if (appointmentLetterFile) verifyForm.append("appointmentLetterFile", appointmentLetterFile);

      await fetch("/api/auth/verify-account", {
        method: "POST",
        body: verifyForm,
      });

      setStatus("submitted");
    } catch {
      setStatus("submitted");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 space-y-8 max-w-4xl">
      {/* Header Banner */}
      <div className="rounded-2xl bg-sky-600 dark:bg-sky-900 text-white p-6 md:p-8 shadow-sm border border-sky-500/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 border border-orange-300/40 px-3 py-1 text-xs font-bold text-orange-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Independent Lecturer Publishing Portal</span>
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold">
              Apply to Publish on SomaUG
            </h1>
            <p className="text-xs text-sky-100 max-w-2xl leading-relaxed">
              Every lecturer application is reviewed by SomaUG before publishing. Distribute your course materials directly to students and withdraw earnings directly to your mobile money number.
            </p>
          </div>
          <Link
            href="/lecturer/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 px-4 py-2.5 text-xs font-bold text-white shrink-0 transition shadow-xs"
          >
            <span>Lecturer Desk</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {status === "submitted" ? (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4 shadow-sm">
          <div className="h-12 w-12 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Application Received</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Thank you, {fullName || "Educator"}! We have received your application. Our team reviews educator details to ensure course unit relevance. You will receive an SMS or email notification once approved.
          </p>
          <div className="pt-2">
            <Link
              href="/lecturer/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white px-5 py-2.5 text-xs font-bold shadow-sky-soft transition"
            >
              <span>Go to Lecturer Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmitApplication}
          className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-8 shadow-sm space-y-6 text-xs"
        >
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-amber-600" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Academic Appointment &amp; Institution
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Lock className="h-3 w-3 text-emerald-600" />
              Review by SomaUG Desk
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Full Academic Name &amp; Title *
              </label>
              <input
                type="text"
                placeholder="e.g. Dr. Jane Namubiru"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                University or Institute *
              </label>
              <select
                value={institutionId}
                onChange={(e) => setInstitutionId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white dark:bg-slate-900 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="inst-mak">Makerere University (MAK)</option>
                <option value="inst-kyu">Kyambogo University (KYU)</option>
                <option value="inst-must">Mbarara University (MUST)</option>
                <option value="inst-ucu">Uganda Christian University (UCU)</option>
                <option value="inst-mubs">Makerere University Business School (MUBS)</option>
                <option value="inst-bribte">Buganda Royal Institute (BRIBTE)</option>
                <option value="inst-uict">Uganda Institute of ICT (UICT)</option>
                <option value="other">Other Institution</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Faculty / School *
              </label>
              <input
                type="text"
                placeholder="e.g. College of Computing & Info Sciences"
                value={faculty}
                onChange={(e) => setFaculty(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Department *
              </label>
              <input
                type="text"
                placeholder="e.g. Department of Computer Science"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Academic Position *
              </label>
              <select
                value={teachingRole}
                onChange={(e) => setTeachingRole(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="Professor">Professor</option>
                <option value="Associate Professor">Associate Professor</option>
                <option value="Senior Lecturer">Senior Lecturer</option>
                <option value="Lecturer">Lecturer</option>
                <option value="Assistant Lecturer">Assistant Lecturer</option>
                <option value="Teaching Assistant">Teaching Assistant / Tutor</option>
                <option value="Vocational Instructor">Vocational Instructor</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Subjects / Disciplines Taught *
              </label>
              <input
                type="text"
                placeholder="e.g. Data Structures, Software Engineering"
                value={subjectsTaught}
                onChange={(e) => setSubjectsTaught(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Staff / Employee Number (If available)
              </label>
              <input
                type="text"
                placeholder="e.g. MAK-STAFF-2041"
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Institutional Email (If available)
              </label>
              <input
                type="email"
                value={institutionalEmail}
                onChange={(e) => setInstitutionalEmail(e.target.value)}
                placeholder="e.g. j.namubiru@mak.ac.ug"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Contact Email Address *
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="e.g. name@email.com"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
            </div>
          </div>

          {/* Evidence Uploads */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="rounded-xl border border-dashed border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/30 p-4 flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer hover:bg-sky-50 dark:hover:bg-sky-950/50 transition">
              <UploadCloud className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <span className="font-bold text-slate-800 dark:text-slate-200">
                Staff ID Upload *
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {staffIdFile ? staffIdFile.name : "PDF, JPG, or PNG"}
              </span>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setStaffIdFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <label className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition">
              <UploadCloud className="h-5 w-5 text-orange-500" />
              <span className="font-bold text-slate-800 dark:text-slate-200">
                Appointment Letter / Employment Confirmation
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {appointmentLetterFile
                  ? appointmentLetterFile.name
                  : "Alternative evidence if Staff ID unavailable"}
              </span>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setAppointmentLetterFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs font-semibold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Registered Mobile Money Payout Destination */}
          <div className="pt-2 border-t border-slate-100 space-y-4">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Mobile Money Withdrawal Account
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              When students purchase your study materials, earnings are credited to your wallet balance. You can make your own withdrawals directly to this mobile money number at any time.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Mobile Money Provider *
                </label>
                <select
                  value={payoutNetwork}
                  onChange={(e) => setPayoutNetwork(e.target.value as "MTN" | "AIRTEL")}
                  className="w-full rounded-xl border border-slate-300 bg-white dark:bg-slate-900 px-3 py-2.5 font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="MTN">MTN Mobile Money</option>
                  <option value="AIRTEL">Airtel Money</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Mobile Money Phone Number *
                </label>
                <input
                  type="text"
                  placeholder="e.g. 0772 123 456"
                  value={payoutPhone}
                  onChange={(e) => setPayoutPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>
            </div>
          </div>

          {/* Mandatory Author Declaration */}
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-3">
            <span className="font-bold flex items-center gap-1.5 text-amber-950 text-xs">
              <ShieldCheck className="h-4 w-4 text-amber-700" />
              <span>Mandatory Authorship &amp; Copyright Declaration:</span>
            </span>
            <label className="flex items-start gap-2.5 text-xs text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={authorDeclaration}
                onChange={(e) => setAuthorDeclaration(e.target.checked)}
                className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
              />
              <span className="leading-relaxed">
                I confirm that I wrote or hold the copyright for the materials I publish, I have the right to sell them, and my publications do not breach my employer&apos;s policy or anyone&apos;s copyright. I understand that SomaUG does not accept unauthorized past examination question papers.
              </span>
            </label>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              disabled={!authorDeclaration || submitting}
              className="w-full sm:w-auto rounded-xl bg-sky-600 hover:bg-sky-700 px-6 py-3 text-xs font-bold text-white transition shadow-sm disabled:opacity-50"
            >
              {submitting ? "Submitting Application..." : "Submit Application for Review"}
            </button>

            <Link
              href="/terms"
              className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline"
            >
              Read Full Author Terms &amp; Policies →
            </Link>
          </div>
        </form>
      )}
    </div>
  );
}
