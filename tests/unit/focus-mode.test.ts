import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import {
  validateFocusDuration,
  formatCountdown,
  computeRemainingMs,
  isNativeAndroidBridgeAvailable,
  getAndroidDndPermissionStatus,
  tryActivateAndroidDnd,
  FocusSessionRecord,
} from "@/lib/focus/focus-mode";
import { GET, POST } from "@/app/api/student/focus/route";
import { createSessionToken, registerUser } from "@/lib/auth/user-store";

describe("Student Focus Mode Engine & API", () => {
  it("validates study durations strictly (1..480 whole minutes)", () => {
    expect(validateFocusDuration(25).valid).toBe(true);
    expect(validateFocusDuration(45).valid).toBe(true);
    expect(validateFocusDuration(60).valid).toBe(true);
    expect(validateFocusDuration(120).valid).toBe(true);
    expect(validateFocusDuration(0).valid).toBe(false);
    expect(validateFocusDuration(-10).valid).toBe(false);
    expect(validateFocusDuration(481).valid).toBe(false);
    expect(validateFocusDuration(25.5).valid).toBe(false);
  });

  it("never fakes Android DND permission or active status on Web/Node", () => {
    expect(isNativeAndroidBridgeAvailable()).toBe(false);
    expect(getAndroidDndPermissionStatus()).toBe("unavailable_on_web");
    expect(tryActivateAndroidDnd("starred", true)).toBe(false);
  });

  it("computes remaining countdown accurately for running and paused sessions", () => {
    const now = 1_700_000_000_000;
    const running: FocusSessionRecord = {
      sessionId: "f1",
      studentId: "s1",
      durationMinutes: 25,
      startedAtMs: now,
      endsAtMs: now + 25 * 60 * 1000,
      pausedRemainingMs: null,
      status: "running",
      callRule: "starred",
      allowRepeatCallers: true,
      systemDndActive: false,
    };
    expect(computeRemainingMs(running, now + 5 * 60 * 1000)).toBe(20 * 60 * 1000);
    expect(formatCountdown(20 * 60 * 1000)).toBe("20:00");
    expect(formatCountdown(3661 * 1000)).toBe("01:01:01");

    const paused: FocusSessionRecord = {
      ...running,
      status: "paused",
      pausedRemainingMs: 12 * 60 * 1000,
    };
    expect(computeRemainingMs(paused, now + 999999)).toBe(12 * 60 * 1000);
  });

  it("enforces student auth, prevents duplicate active sessions, and handles pause/resume/cancel", async () => {
    const unauthRes = await GET(new NextRequest("http://localhost:3000/api/student/focus"));
    expect(unauthRes.status).toBe(401);

    const student = registerUser({
      email: `focus-${Date.now()}@mak.ac.ug`,
      password: "Password123!",
      fullName: "Focus Student",
      role: "student",
      institutionId: "inst-mak",
    });
    const token = createSessionToken(student);
    const cookieHeader = `somaug_session=${token}`;

    // Start session
    const startRes = await POST(
      new NextRequest("http://localhost:3000/api/student/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ action: "start", durationMinutes: 45, callRule: "contacts" }),
      })
    );
    expect(startRes.status).toBe(200);
    const startData = await startRes.json();
    expect(startData.session.status).toBe("running");
    expect(startData.session.systemDndActive).toBe(false);

    // Duplicate start must return 409 Conflict
    const dupRes = await POST(
      new NextRequest("http://localhost:3000/api/student/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ action: "start", durationMinutes: 25 }),
      })
    );
    expect(dupRes.status).toBe(409);

    // Pause -> Resume -> Cancel
    const pauseRes = await POST(
      new NextRequest("http://localhost:3000/api/student/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ action: "pause" }),
      })
    );
    expect((await pauseRes.json()).session.status).toBe("paused");

    const resumeRes = await POST(
      new NextRequest("http://localhost:3000/api/student/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ action: "resume" }),
      })
    );
    expect((await resumeRes.json()).session.status).toBe("running");

    const cancelRes = await POST(
      new NextRequest("http://localhost:3000/api/student/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieHeader },
        body: JSON.stringify({ action: "cancel" }),
      })
    );
    expect((await cancelRes.json()).session.status).toBe("cancelled");
  });
});
