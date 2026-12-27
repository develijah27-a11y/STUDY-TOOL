import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { createSessionToken } from "@/lib/auth/user-store";
import { dbStore } from "@/lib/db/in-memory-store";
import { GET as adminGet, POST as adminPost } from "@/app/api/admin/route";
import { GET as walletGet, POST as walletPost } from "@/app/api/wallet/route";
import { POST as downloadAuthPost } from "@/app/api/documents/[id]/download-auth/route";
import { POST as renewLicensePost } from "@/app/api/documents/[id]/renew-license/route";
import { GET as readerGet, POST as readerPost } from "@/app/api/reader/route";
import { GET as notificationsGet, POST as notificationsPost } from "@/app/api/notifications/route";

function cookieFor(id: string, role: "student" | "lecturer" | "admin" | "developer") {
  const token = createSessionToken({
    id,
    role,
    email: `${id}@somaug.ac.ug`,
    fullName: id,
    passwordHash: "test",
    createdAt: new Date().toISOString(),
  });
  return `somaug_session=${token}`;
}

describe("API Session & Ownership Security Hardening", () => {
  beforeEach(() => {
    dbStore.resetAndSeed();
  });

  it("blocks unauthenticated and non-admin callers on /api/admin", async () => {
    const unauthGet = await adminGet(new NextRequest("http://localhost:3000/api/admin?adminId=user-admin-develijah"));
    expect(unauthGet.status).toBe(401);

    const studentGet = await adminGet(
      new NextRequest("http://localhost:3000/api/admin?adminId=user-admin-develijah", {
        headers: { cookie: cookieFor("user-student-1", "student") },
      })
    );
    expect(studentGet.status).toBe(403);

    const unauthPost = await adminPost(
      new NextRequest("http://localhost:3000/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminId: "user-admin-develijah", action: "review_lecturer" }),
      })
    );
    expect(unauthPost.status).toBe(401);
  });

  it("blocks unauthenticated and cross-user access on /api/wallet", async () => {
    const unauthGet = await walletGet(new NextRequest("http://localhost:3000/api/wallet?userId=user-student-1"));
    expect(unauthGet.status).toBe(401);

    const crossUserGet = await walletGet(
      new NextRequest("http://localhost:3000/api/wallet?userId=user-student-2&targetUserId=user-student-2", {
        headers: { cookie: cookieFor("user-student-1", "student") },
      })
    );
    expect(crossUserGet.status).toBe(403);

    const validGet = await walletGet(
      new NextRequest("http://localhost:3000/api/wallet?walletType=student", {
        headers: { cookie: cookieFor("user-student-1", "student") },
      })
    );
    expect(validGet.status).toBe(200);

    const crossPinPost = await walletPost(
      new NextRequest("http://localhost:3000/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieFor("user-student-1", "student") },
        body: JSON.stringify({ action: "set_pin", userId: "user-student-2", newPin: "9999" }),
      })
    );
    expect(crossPinPost.status).toBe(403);
  });

  it("enforces session & ownership on download-auth, renew-license, reader, and notifications", async () => {
    const docId = "doc-csc2101-notes";
    const unauthDownload = await downloadAuthPost(
      new NextRequest(`http://localhost:3000/api/documents/${docId}/download-auth`, {
        method: "POST",
        body: JSON.stringify({ studentId: "user-student-1", deviceInstallationId: "dev-1" }),
      }),
      { params: { id: docId } }
    );
    expect(unauthDownload.status).toBe(401);

    const unauthRenew = await renewLicensePost(
      new NextRequest(`http://localhost:3000/api/documents/${docId}/renew-license`, {
        method: "POST",
        body: JSON.stringify({ studentId: "user-student-1", deviceInstallationId: "dev-1" }),
      }),
      { params: { id: docId } }
    );
    expect(unauthRenew.status).toBe(401);

    const spoofedReaderGet = await readerGet(
      new NextRequest(`http://localhost:3000/api/reader?userId=user-student-1&documentId=${docId}&page=1`)
    );
    expect(spoofedReaderGet.status).toBe(401);

    const unauthReaderPost = await readerPost(
      new NextRequest("http://localhost:3000/api/reader", {
        method: "POST",
        body: JSON.stringify({ action: "add_note", studentId: "user-student-1", documentId: docId, noteText: "x" }),
      })
    );
    expect(unauthReaderPost.status).toBe(401);

    const unauthNotifGet = await notificationsGet(
      new NextRequest("http://localhost:3000/api/notifications?userId=user-student-1")
    );
    expect(unauthNotifGet.status).toBe(401);

    const unauthNotifPost = await notificationsPost(
      new NextRequest("http://localhost:3000/api/notifications", {
        method: "POST",
        body: JSON.stringify({ action: "mark_all_read", userId: "user-student-1" }),
      })
    );
    expect(unauthNotifPost.status).toBe(401);
  });
});
