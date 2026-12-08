import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { registerUser, createSessionToken } from "@/lib/auth/user-store";
import { dbStore } from "@/lib/db/in-memory-store";
import { getInstitutionName, getProgrammeName } from "@/lib/constants/academic";
import { persistUserRegistrationToSupabase } from "@/lib/supabase/persistence";
import { sendTransactionalNotification } from "@/lib/notifications/notification-service";

// Validates passwords: min 6 characters
function isSufficientPassword(password: string): boolean {
  return password.length >= 6;
}

export async function POST(req: NextRequest) {
  try {
    // 1. Rate Limiting for account creation: max 15 registrations per IP per 5 minutes
    const rateCheck = checkRateLimit(req, 15, 300000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: "Too many registration attempts from this network. Please wait a few minutes.",
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const phoneNumber = typeof body.phoneNumber === "string" ? body.phoneNumber.trim() : "";
    const role = body.role === "lecturer" ? "lecturer" : "student";

    const {
      institutionId,
      faculty,
      programmeId,
      academicYear,
      semester,
      activeCourseUnits,
      department,
      teachingRole,
      staffId,
      coursesTaught,
      payoutMobileNumber,
      payoutMobileNetwork,
      avatarUrl,
    } = body;

    const parsedUnits = Array.isArray(activeCourseUnits)
      ? activeCourseUnits.map((u: string) => String(u).trim()).filter(Boolean)
      : typeof activeCourseUnits === "string"
        ? activeCourseUnits
          .split(",")
          .map((u) => u.trim())
          .filter(Boolean)
        : undefined;

    const parsedCoursesTaught = Array.isArray(coursesTaught)
      ? coursesTaught.map((c: string) => String(c).trim()).filter(Boolean)
      : typeof coursesTaught === "string"
        ? coursesTaught
          .split(",")
          .map((c) => c.trim().toUpperCase())
          .filter(Boolean)
        : undefined;

    if (!email || !password || !fullName) {
      return NextResponse.json(
        { error: "Full legal name, email address, and password are required." },
        { status: 400 }
      );
    }

    // Email format validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please provide a valid email address." }, { status: 400 });
    }

    // Password validation (min 6 characters)
    if (!isSufficientPassword(password)) {
      return NextResponse.json(
        {
          error: "Password must be at least 6 characters long.",
        },
        { status: 400 }
      );
    }

    // 2. Persist account in authoritative local user store
    const localUser = registerUser({
      email,
      password,
      fullName,
      phoneNumber: phoneNumber || undefined,
      role,
      institutionId,
      faculty: faculty?.trim(),
      programmeId,
      academicYear: academicYear ? Number(academicYear) : undefined,
      semester: semester ? Number(semester) : undefined,
      activeCourseUnits: parsedUnits,
      department: department?.trim(),
      teachingRole: teachingRole?.trim(),
      staffId: staffId?.trim(),
      coursesTaught: parsedCoursesTaught,
      payoutMobileNumber: payoutMobileNumber?.trim(),
      payoutMobileNetwork: payoutMobileNetwork === "AIRTEL" ? "AIRTEL" : "MTN",
      avatarUrl: typeof avatarUrl === "string" ? avatarUrl : undefined,
    });

    const userId = localUser.id;
    const now = new Date().toISOString();

    // 3. Initialize in in-memory store so all queries resolve
    dbStore.profiles.push({
      id: userId,
      email,
      fullName,
      phoneNumber: phoneNumber || undefined,
      institutionId: institutionId || "inst-mak",
      programmeId: programmeId || "prog-bsse",
      academicYear: academicYear ? Number(academicYear) : 1,
      semester: semester ? Number(semester) : 1,
      createdAt: now,
      updatedAt: now,
    });

    if (role === "lecturer") {
      dbStore.lecturerProfiles.push({
        id: `lec-${userId}`,
        userId,
        fullName,
        institutionId: institutionId || "inst-mak",
        department: department?.trim() || "Department of Academic Studies",
        teachingRole: teachingRole?.trim() || "Lecturer",
        institutionalEmail: email,
        verificationStatus: "under_review",
        payoutMobileNumber: payoutMobileNumber?.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      });
    }

    dbStore.userRoles.set(userId, [role]);

    // Initialize UGX wallet
    dbStore.walletAccounts.push({
      id: `wal-${userId}`,
      userId,
      walletType: role,
      currency: "UGX",
      ledgerAccountId: role === "lecturer" ? "acc-2020-lecturer-payables" : "acc-2010-student-wallets",
      spendableBalanceUGX: 0,
      reservedBalanceUGX: 0,
      pinHash: undefined,
      pinAttempts: 0,
      isLocked: false,
      createdAt: now,
      updatedAt: now,
    });

    // 4. Register in Supabase Auth & send notification in parallel (bounded so sign-up stays fast)
    const backgroundTasks = (async () => {
      try {
        const adminSupabase = createAdminClient();
        const sbMeta = {
          full_name: fullName,
          phone_number: phoneNumber || "",
          role,
          institutionId: localUser.institutionId,
          institutionName: localUser.institutionName || getInstitutionName(localUser.institutionId),
          programmeId: localUser.programmeId,
          programme: localUser.programme || getProgrammeName(localUser.programmeId),
          academicYear: localUser.academicYear,
          semester: localUser.semester,
          activeCourseUnits: localUser.activeCourseUnits || [],
          faculty: localUser.faculty || "",
          department: localUser.department || "",
        };

        await Promise.allSettled([
          adminSupabase.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: sbMeta,
          }),
          persistUserRegistrationToSupabase({
            userId,
            email,
            fullName,
            role,
            institutionId: localUser.institutionId,
            department: localUser.department,
            teachingRole: localUser.teachingRole,
            payoutMobileNumber: localUser.payoutMobileNumber,
            payoutMobileNetwork: localUser.payoutMobileNetwork,
          }),
          sendTransactionalNotification({
            userId,
            email,
            category: "verification",
            title:
              role === "lecturer"
                ? "Welcome to SomaUG Academic — Lecturer Application Received"
                : "Welcome to SomaUG Academic!",
            message:
              role === "lecturer"
                ? `Hello ${fullName}, thank you for applying as a lecturer on SomaUG Academic. Your credentials are under review and you will be notified once verified.`
                : `Hello ${fullName}, your SomaUG Academic student account is ready! Explore university notes, preview pages for free, and top up with MTN or Airtel Mobile Money.`,
          }),
        ]);
      } catch (sbErr) {
        console.warn("Supabase background registration fallback:", sbErr);
      }
    })();
    await Promise.race([backgroundTasks, new Promise((resolve) => setTimeout(resolve, 800))]);

    // 5. Create session token and HTTP-only cookie
    const sessionToken = createSessionToken(localUser);

    const response = NextResponse.json({
      success: true,
      user: {
        id: userId,
        email: localUser.email,
        fullName: localUser.fullName,
        role: localUser.role,
        roles: [localUser.role],
        verificationStatus: localUser.verificationStatus,
        institutionId: localUser.institutionId,
        institutionName: localUser.institutionName || getInstitutionName(localUser.institutionId),
        faculty: localUser.faculty,
        department: localUser.department,
        programmeId: localUser.programmeId,
        programme: localUser.programme || getProgrammeName(localUser.programmeId),
        academicYear: localUser.academicYear,
        semester: localUser.semester,
        activeCourseUnits: localUser.activeCourseUnits || [],
        selectedCourses: localUser.activeCourseUnits || [],
        teachingRole: localUser.teachingRole,
        staffId: localUser.staffId,
        coursesTaught: localUser.coursesTaught || [],
        payoutMobileNumber: localUser.payoutMobileNumber,
        payoutMobileNetwork: localUser.payoutMobileNetwork,
        avatarUrl: localUser.avatarUrl,
      },
      token: sessionToken,
      message:
        role === "lecturer"
          ? "Lecturer account created successfully. Welcome to SomaUG Academic!"
          : "Student account created successfully! You are now signed in.",
    });

    response.cookies.set({
      name: "somaug_session",
      value: sessionToken,
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Account registration error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
