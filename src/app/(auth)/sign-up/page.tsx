"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getInstitutionName,
  getProgrammeName,
  SEEDED_INSTITUTIONS,
  SEEDED_PROGRAMMES,
} from "@/lib/constants/academic";
import { SuccessRingCheck } from "@/components/common/success-ring-check";
import {
  Lock,
  Mail,
  User,
  Building2,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Eye,
  EyeOff,
} from "lucide-react";

export default function SignUpPage() {
  const router = useRouter();

  const [role, setRole] = useState<"student" | "lecturer">("student");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [institutionId, setInstitutionId] = useState("inst-mak");
  const [programmeId, setProgrammeId] = useState("prog-bsse");
  const [customProgramme, setCustomProgramme] = useState("");
  const [academicYear, setAcademicYear] = useState<number>(2);
  const [semester, setSemester] = useState<number>(1);
  const [activeCourseUnits, setActiveCourseUnits] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Live password validation checks
  const hasMinLength = password.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /\d/.test(password);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!agreeTerms) {
      setErrorMsg("Please accept the Terms of Use and Privacy Policy.");
      setLoading(false);
      return;
    }

    if (!hasMinLength || !hasLetter || !hasNumber) {
      setErrorMsg("Please ensure password meets the security requirements below.");
      setLoading(false);
      return;
    }

    try {
      const parsedUnits = activeCourseUnits
        .split(",")
        .map((u) => u.trim())
        .filter(Boolean);

      const resolvedProgramme =
        programmeId === "__other__" ? customProgramme.trim() || "Other Programme" : programmeId;

      const res = await fetch("/api/auth/sign-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          fullName,
          phoneNumber: role === "student" ? phoneNumber.trim() : undefined,
          role,
          institutionId: role === "student" ? institutionId : undefined,
          programmeId: role === "student" ? resolvedProgramme : undefined,
          academicYear: role === "student" ? Number(academicYear) : undefined,
          semester: role === "student" ? Number(semester) : undefined,
          activeCourseUnits: role === "student" ? parsedUnits : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Failed to create account.");
        return;
      }

      if (typeof window !== "undefined" && data.user) {
        const instName = getInstitutionName(institutionId);
        const progName =
          programmeId === "__other__"
            ? customProgramme.trim() || "Other Programme"
            : getProgrammeName(programmeId);
        const fullUser = {
          ...data.user,
          institutionId,
          institutionName: data.user.institutionName || instName,
          programmeId: resolvedProgramme,
          programme: data.user.programme || progName,
          academicYear: Number(academicYear),
          semester: Number(semester),
          selectedCourses: parsedUnits,
          activeCourseUnits: parsedUnits,
        };
        localStorage.setItem("somaug_user_session", JSON.stringify(fullUser));
      }

      setSuccessMsg(data.message);
      setTimeout(() => {
        const dest = role === "lecturer" ? "/lecturer/dashboard" : "/student/dashboard";
        if (typeof window !== "undefined") {
          window.location.href = dest;
        } else {
          router.push(dest);
        }
      }, 800);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Registration request failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100svh-5rem)] flex items-center justify-center py-8 px-4 sm:px-6 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-9 shadow-lg space-y-5">
        {/* Clean Brand & Role Toggle */}
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center justify-center gap-2.5">
            <img
              src="/images/somaug-logo.png"
              alt="SomaUG"
              className="h-9 w-9 rounded-xl object-cover shadow-xs"
            />
            <span className="text-xl font-black tracking-tight text-sky-700 dark:text-sky-400">
              SomaUG
            </span>
          </Link>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Create your account
          </h1>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => setRole("student")}
            className={`rounded-lg py-2 text-xs font-bold transition flex items-center justify-center gap-1.5 ${role === "student"
              ? "bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-xs"
              : "text-slate-600 dark:text-slate-300"
              }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>Student</span>
          </button>
          <button
            type="button"
            onClick={() => setRole("lecturer")}
            className={`rounded-lg py-2 text-xs font-bold transition flex items-center justify-center gap-1.5 ${role === "lecturer"
              ? "bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-400 shadow-xs"
              : "text-slate-600 dark:text-slate-300"
              }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Lecturer</span>
          </button>
        </div>

        <div>

            {errorMsg && (
              <div className="mt-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs font-semibold text-red-800 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="mt-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-2.5">
                <SuccessRingCheck size="sm" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleRegister} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Full Legal Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3 h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Grace Namukasa or Dr. David Okello"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition"
                    required
                  />
                </div>
              </div>

              {role === "student" && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Phone Number (Mobile Money / Contact)
                  </label>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="e.g. 0772 123 456 or +256 701 234 567"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition"
                    required
                  />
                </div>
              )}

              <div className={`grid grid-cols-1 ${role === "student" ? "sm:grid-cols-2" : ""} gap-3.5`}>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {role === "lecturer" ? "Email" : "Email Address"}
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={role === "lecturer" ? "name@university.ac.ug" : "name@email.com"}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white focus:bg-white dark:bg-slate-900 focus:border-[#0B192C] focus:ring-2 focus:ring-[#0B192C]/10 outline-none transition"
                      required
                    />
                  </div>
                </div>

                {role === "student" && (
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      University / Vocational Institute
                    </label>
                    <div className="relative">
                      <Building2 className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <select
                        value={institutionId}
                        onChange={(e) => setInstitutionId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 pl-10 pr-4 py-2.5 text-xs text-slate-900 dark:text-white outline-none transition font-medium"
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
                  </div>
                )}
              </div>

              {/* Student Academic Details (Programme, Year, Semester, Course Units) */}
              {role === "student" && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label htmlFor="signup-programme" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Programme
                      </label>
                      <select
                        id="signup-programme"
                        value={programmeId}
                        onChange={(e) => setProgrammeId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-sky-500"
                      >
                        {(
                          [
                            { key: "bachelors", label: "Bachelors Degree Programmes" },
                            { key: "diploma", label: "Diploma Programmes" },
                            { key: "certificate", label: "Certificate Programmes" },
                            { key: "postgraduate", label: "Postgraduate Programmes" },
                            { key: "masters", label: "Masters Programmes" },
                          ] as const
                        ).map(({ key, label }) => {
                          const items = SEEDED_PROGRAMMES.filter((p) => p.degreeLevel === key);
                          if (items.length === 0) return null;
                          return (
                            <optgroup key={key} label={label}>
                              {items.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.code})
                                </option>
                              ))}
                            </optgroup>
                          );
                        })}
                        <option value="__other__">Other (Type Programme Name)</option>
                      </select>
                      {programmeId === "__other__" && (
                        <input
                          type="text"
                          value={customProgramme}
                          onChange={(e) => setCustomProgramme(e.target.value)}
                          placeholder="Enter your programme name"
                          className="mt-2 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium outline-none focus:border-sky-500"
                          required
                        />
                      )}
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Year of Study</label>
                      <select
                        value={academicYear}
                        onChange={(e) => setAcademicYear(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium outline-none"
                      >
                        <option value={1}>Year 1</option>
                        <option value={2}>Year 2</option>
                        <option value={3}>Year 3</option>
                        <option value={4}>Year 4</option>
                        <option value={5}>Year 5</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Semester</label>
                      <select
                        value={semester}
                        onChange={(e) => setSemester(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium outline-none"
                      >
                        <option value={1}>Semester I</option>
                        <option value={2}>Semester II</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Active Course Units (Current Semester)
                    </label>
                    <input
                      type="text"
                      value={activeCourseUnits}
                      onChange={(e) => setActiveCourseUnits(e.target.value)}
                      placeholder="e.g. Data Structures, Constitutional Law (comma separated)"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-sky-500"
                    />
                    {activeCourseUnits.trim() && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2">
                        <span className="text-xs text-slate-500">Units:</span>
                        {activeCourseUnits
                          .split(",")
                          .map((u) => u.trim())
                          .filter(Boolean)
                          .map((unit) => (
                            <span
                              key={unit}
                              className="inline-flex items-center rounded bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 px-2 py-0.5 text-xs font-bold border border-sky-200 dark:border-sky-800"
                            >
                              {unit}
                            </span>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-10 py-2.5 text-xs text-slate-900 dark:text-white focus:bg-white dark:bg-slate-900 dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition font-medium"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 dark:text-slate-400 transition"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {/* Password Strength Indicators */}
                <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
                  <span className={`flex items-center gap-1 ${hasMinLength ? "text-emerald-700 dark:text-emerald-400 font-bold" : ""}`}>
                    {hasMinLength ? "✓" : "•"} Min 8 characters
                  </span>
                  <span className={`flex items-center gap-1 ${hasLetter ? "text-emerald-700 dark:text-emerald-400 font-bold" : ""}`}>
                    {hasLetter ? "✓" : "•"} Contains letter
                  </span>
                  <span className={`flex items-center gap-1 ${hasNumber ? "text-emerald-700 dark:text-emerald-400 font-bold" : ""}`}>
                    {hasNumber ? "✓" : "•"} Contains number
                  </span>
                </div>
              </div>

              {/* Mandatory Consent Checkbox */}
              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-2">
                <input
                  type="checkbox"
                  required
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-0.5 rounded accent-sky-600"
                />
                <span className="leading-relaxed">
                  I agree to the{" "}
                  <Link href="/terms" target="_blank" className="font-bold underline text-sky-600 dark:text-sky-400 hover:text-sky-800">
                    Terms of Use
                  </Link>{" "}
                  and{" "}
                  <Link href="/privacy" target="_blank" className="font-bold underline text-sky-600 dark:text-sky-400 hover:text-sky-800">
                    Privacy Policy
                  </Link>.
                </span>
              </label>

              <button
                type="submit"
                disabled={loading || !agreeTerms}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-600 px-5 py-3 text-xs font-bold text-white shadow-xs active:scale-[0.99] disabled:opacity-50 transition"
              >
                <span>{loading ? "Creating Account..." : "Complete Registration"}</span>
                <ArrowRight className="h-4 w-4 text-white" />
              </button>
            </form>
          </div>

          <div className="pt-6 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
            Already have an account?{" "}
            <Link href="/sign-in" className="font-extrabold text-sky-600 dark:text-sky-400 hover:underline">
              Sign in here →
            </Link>
          </div>
      </div>
    </div>
  );
}
