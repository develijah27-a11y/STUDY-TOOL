import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken } from "@/lib/auth/user-store";
import { FocusSessionRecord, validateFocusDuration } from "@/lib/focus/focus-mode";

// Server-side per-student session registry to prevent duplicate concurrent sessions
const focusSessionsByStudent = new Map<string, FocusSessionRecord>();

function getAuthenticatedStudentId(req: NextRequest): string | null {
  const token = req.cookies.get("somaug_session")?.value;
  if (!token) return null;
  const user = verifySessionToken(token);
  if (!user || user.role !== "student") return null;
  return user.id;
}

export async function GET(req: NextRequest) {
  const studentId = getAuthenticatedStudentId(req);
  if (!studentId) {
    return NextResponse.json({ error: "Unauthorized: Student sign-in required." }, { status: 401 });
  }

  const current = focusSessionsByStudent.get(studentId) || null;
  if (current && current.status === "running" && Date.now() >= current.endsAtMs) {
    current.status = "completed";
    focusSessionsByStudent.set(studentId, current);
  }

  return NextResponse.json({
    success: true,
    session: current,
  });
}

export async function POST(req: NextRequest) {
  const studentId = getAuthenticatedStudentId(req);
  if (!studentId) {
    return NextResponse.json({ error: "Unauthorized: Student sign-in required." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "");
    const existing = focusSessionsByStudent.get(studentId) || null;

    if (action === "start") {
      if (existing && (existing.status === "running" || existing.status === "paused")) {
        if (existing.status === "running" && Date.now() >= existing.endsAtMs) {
          existing.status = "completed";
        } else {
          return NextResponse.json(
            {
              error: "A Focus Mode session is already active. End or resume it first.",
              session: existing,
            },
            { status: 409 }
          );
        }
      }

      const durationMinutes = Number(body.durationMinutes);
      const check = validateFocusDuration(durationMinutes);
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }

      const now = Date.now();
      const record: FocusSessionRecord = {
        sessionId: `focus-${studentId}-${now}`,
        studentId,
        durationMinutes,
        startedAtMs: now,
        endsAtMs: now + durationMinutes * 60 * 1000,
        pausedRemainingMs: null,
        status: "running",
        callRule: body.callRule || "starred",
        allowRepeatCallers: Boolean(body.allowRepeatCallers ?? true),
        systemDndActive: Boolean(body.systemDndActive),
      };

      focusSessionsByStudent.set(studentId, record);
      return NextResponse.json({ success: true, session: record });
    }

    if (!existing) {
      return NextResponse.json({ error: "No active Focus Mode session found." }, { status: 404 });
    }

    if (action === "pause" && existing.status === "running") {
      const remaining = Math.max(0, existing.endsAtMs - Date.now());
      existing.status = "paused";
      existing.pausedRemainingMs = remaining;
      existing.systemDndActive = Boolean(body.systemDndActive);
      focusSessionsByStudent.set(studentId, existing);
      return NextResponse.json({ success: true, session: existing });
    }

    if (action === "resume" && existing.status === "paused") {
      const remaining = Math.max(0, existing.pausedRemainingMs ?? 0);
      existing.status = remaining > 0 ? "running" : "completed";
      existing.endsAtMs = Date.now() + remaining;
      existing.pausedRemainingMs = null;
      existing.systemDndActive = Boolean(body.systemDndActive);
      focusSessionsByStudent.set(studentId, existing);
      return NextResponse.json({ success: true, session: existing });
    }

    if (action === "complete" || action === "cancel") {
      existing.status = action === "complete" ? "completed" : "cancelled";
      existing.pausedRemainingMs = null;
      existing.systemDndActive = false;
      focusSessionsByStudent.set(studentId, existing);
      return NextResponse.json({ success: true, session: existing });
    }

    return NextResponse.json({ error: "Invalid Focus Mode action." }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Focus Mode request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
