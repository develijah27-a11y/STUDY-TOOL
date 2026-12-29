import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/verify-account/route";
import { registerUser, updateUserVerification, createSessionToken } from "@/lib/auth/user-store";

describe("Account Verification Reliability & Duplicate Guard", () => {
  it("submits student verification once and blocks duplicate submission while pending", async () => {
    const email = `verify-test-${Date.now()}@mak.ac.ug`;
    const user = registerUser({
      email,
      password: "Password123!",
      fullName: "Test Student",
      role: "student",
      institutionId: "inst-mak",
    });

    const cookie = `somaug_session=${createSessionToken(user)}`;
    const firstReq = new NextRequest("http://localhost:3000/api/auth/verify-account", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        userId: user.id,
        role: "student",
        institutionId: "inst-mak",
        faculty: "School of Computing & Informatics",
        department: "Software Engineering",
        programmeId: "prog-bsse",
        academicYear: 2,
        registrationNumber: "23/U/99999/PS",
        studentIdCardUrl: "uploaded:id.jpg",
      }),
    });

    const firstRes = await POST(firstReq);
    const firstData = await firstRes.json();
    expect(firstRes.status).toBe(200);
    expect(firstData.success).toBe(true);
    expect(firstData.verificationStatus).toBe("pending_verification");

    // Duplicate submission while pending_verification must be blocked (409)
    const dupReq = new NextRequest("http://localhost:3000/api/auth/verify-account", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        userId: user.id,
        role: "student",
        institutionId: "inst-mak",
        faculty: "School of Computing & Informatics",
        department: "Software Engineering",
        programmeId: "prog-bsse",
        academicYear: 2,
        registrationNumber: "23/U/99999/PS",
        studentIdCardUrl: "uploaded:id.jpg",
      }),
    });

    const dupRes = await POST(dupReq);
    expect(dupRes.status).toBe(409);

    // Once verified, re-submission returns 200 already verified without overwriting
    updateUserVerification(user.id, "verified");
    const verifiedReq = new NextRequest("http://localhost:3000/api/auth/verify-account", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        userId: user.id,
        role: "student",
        institutionId: "inst-mak",
        faculty: "School of Computing & Informatics",
        department: "Software Engineering",
        programmeId: "prog-bsse",
        academicYear: 2,
        registrationNumber: "23/U/99999/PS",
        studentIdCardUrl: "uploaded:id.jpg",
      }),
    });
    const verifiedRes = await POST(verifiedReq);
    const verifiedData = await verifiedRes.json();
    expect(verifiedRes.status).toBe(200);
    expect(verifiedData.verificationStatus).toBe("verified");
  });

  it("rejects verification missing required evidence with 400", async () => {
    const email = `verify-missing-${Date.now()}@mak.ac.ug`;
    const user = registerUser({
      email,
      password: "Password123!",
      fullName: "Missing Evidence Student",
      role: "student",
      institutionId: "inst-mak",
    });

    const cookie = `somaug_session=${createSessionToken(user)}`;
    const req = new NextRequest("http://localhost:3000/api/auth/verify-account", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        userId: user.id,
        role: "student",
        institutionId: "inst-mak",
        faculty: "Faculty of Science",
        department: "Mathematics",
        programmeId: "prog-bsc",
        academicYear: 1,
        registrationNumber: "24/U/11111/PS",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
