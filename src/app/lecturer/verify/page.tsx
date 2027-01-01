"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LecturerVerificationCard } from "@/components/verification/LecturerVerificationCard";

export default function LecturerVerifyPage() {
  const [user, setUser] = useState<{
    id?: string;
    institutionId?: string;
    faculty?: string;
    department?: string;
    teachingRole?: string;
    coursesTaught?: string[];
    verificationStatus?: string;
  }>({});

  useEffect(() => {
    let hasId = false;
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        if (u.id) hasId = true;
        setUser({
          id: u.id,
          institutionId: u.institutionId,
          faculty: u.faculty,
          department: u.department,
          teachingRole: u.teachingRole,
          coursesTaught: u.coursesTaught,
          verificationStatus: u.verificationStatus,
        });
      }
    } catch { }

    if (!hasId) {
      fetch("/api/auth/profile")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.user?.id) {
            const u = data.user;
            setUser({
              id: u.id,
              institutionId: u.institutionId,
              faculty: u.faculty,
              department: u.department,
              teachingRole: u.teachingRole,
              coursesTaught: u.coursesTaught,
              verificationStatus: u.verificationStatus,
            });
          }
        })
        .catch(() => {});
    }
  }, []);

  return (
    <div className="container mx-auto px-4 py-6 max-w-3xl space-y-5">
      <div>
        <Link
          href="/lecturer/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-sky-600 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Lecturer Dashboard</span>
        </Link>
      </div>

      <LecturerVerificationCard
        key={user.id || "lecturer-verify"}
        userId={user.id}
        defaultInstitutionId={user.institutionId}
        defaultFaculty={user.faculty}
        defaultDepartment={user.department}
        defaultTeachingRole={user.teachingRole}
        defaultCoursesTaught={user.coursesTaught}
        initialStatus={user.verificationStatus}
      />
    </div>
  );
}
