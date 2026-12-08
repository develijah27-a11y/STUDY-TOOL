"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { StudentVerificationCard } from "@/components/verification/StudentVerificationCard";

export default function StudentVerifyPage() {
  const [user, setUser] = useState<{
    id?: string;
    institutionId?: string;
    programmeId?: string;
    academicYear?: number;
    verificationStatus?: string;
  }>({});

  useEffect(() => {
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        setUser({
          id: u.id,
          institutionId: u.institutionId,
          programmeId: u.programmeId,
          academicYear: u.academicYear ? Number(u.academicYear) : 2,
          verificationStatus: u.verificationStatus,
        });
      }
    } catch { }
  }, []);

  return (
    <div className="container mx-auto px-4 py-6 max-w-3xl space-y-5">
      <div>
        <Link
          href="/student/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-sky-600 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Student Dashboard</span>
        </Link>
      </div>

      <StudentVerificationCard
        key={user.id || "student-verify"}
        userId={user.id}
        defaultInstitutionId={user.institutionId}
        defaultProgrammeId={user.programmeId}
        defaultYear={user.academicYear}
        initialStatus={user.verificationStatus}
      />
    </div>
  );
}
