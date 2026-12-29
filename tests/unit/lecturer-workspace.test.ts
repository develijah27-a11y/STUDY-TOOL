import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { createSessionToken, registerUser } from "@/lib/auth/user-store";
import { dbStore } from "@/lib/db/in-memory-store";
import { POST as postDocuments } from "@/app/api/documents/route";
import { GET as getWorkspace, POST as postWorkspace } from "@/app/api/lecturer/workspace/route";
import { POST as postWallet } from "@/app/api/wallet/route";
import { POST as postVerify } from "@/app/api/auth/verify-account/route";

function cookieFor(user: { id: string; role: "student" | "lecturer" | "admin"; email: string; fullName: string }) {
  const token = createSessionToken({
    ...user,
    passwordHash: "test",
    createdAt: new Date().toISOString(),
  });
  return `somaug_session=${token}`;
}

describe("Lecturer Workspace: Verification, Publishing Guard, Bundles, Promotions & Analytics", () => {
  it("prevents under-review lecturers from publishing live documents (saves as under_review instead)", async () => {
    const email = `lec-unverified-${Date.now()}@mak.ac.ug`;
    const u = registerUser({
      email,
      password: "Password123",
      fullName: "Unverified Lecturer",
      role: "lecturer",
    });
    expect(u.id).toBeTruthy();
    const cookie = cookieFor({ id: u.id, role: "lecturer", email: u.email, fullName: u.fullName });

    const req = new NextRequest("http://localhost:3000/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        action: "publish_document",
        userId: u.id,
        title: "Pending Lecturer Notes",
        description: "Test notes",
        institutionId: "inst-mak",
        courseUnitId: "course-csc2101",
        documentType: "lecture_notes",
        priceUGX: 5000,
        pageCount: 10,
        ownershipConfirmed: true,
      }),
    });
    const res = await postDocuments(req);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.document.status).toBe("under_review");
    expect(data.document.status).not.toBe("published");
  });

  it("creates bundles, blocks duplicate-ownership double-charging at checkout, and blocks stacking promotions", async () => {
    const lecCookie = cookieFor({
      id: "user-lecturer-1",
      role: "lecturer",
      email: "okello.david@mak.ac.ug",
      fullName: "Assoc. Prof. David Okello",
    });

    const lecDocs = dbStore.documents.filter((d) => d.status === "published" && d.priceUGX >= 2000).slice(0, 2);
    expect(lecDocs.length).toBe(2);

    // 1. Create bundle
    const bRes = await postWorkspace(
      new NextRequest("http://localhost:3000/api/lecturer/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: lecCookie },
        body: JSON.stringify({
          action: "create_bundle",
          title: "CS Semester Pack",
          documentIds: lecDocs.map((d) => d.id),
          bundlePriceUGX: 3000,
        }),
      })
    );
    const bData = await bRes.json();
    expect(bRes.status).toBe(200);
    expect(bData.success).toBe(true);
    expect(bData.bundle.documentIds.length).toBe(2);

    // 2. Student already owns doc 0 -> bundle checkout must charge only 50% (UGX 1,500) and unlock only doc 1
    const studentId = `stu-bundle-${Date.now()}`;
    dbStore.walletAccounts.push({
      id: `wal-${studentId}`,
      userId: studentId,
      walletType: "student",
      ledgerAccountId: `acc-${studentId}`,
      spendableBalanceUGX: 10000,
      reservedBalanceUGX: 0,
      currency: "UGX",
      pinAttempts: 0,
      isLocked: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    dbStore.entitlements.push({
      id: `ent-pre-${Date.now()}`,
      studentId,
      documentId: lecDocs[0].id,
      documentVersion: lecDocs[0].currentVersion || 1,
      orderId: "ord-pre",
      isActive: true,
      grantedAt: new Date().toISOString(),
    });

    const stuCookie = cookieFor({
      id: studentId,
      role: "student",
      email: `${studentId}@students.mak.ac.ug`,
      fullName: "Bundle Student",
    });

    const buyRes = await postWallet(
      new NextRequest("http://localhost:3000/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: stuCookie },
        body: JSON.stringify({ action: "purchase_bundle", bundleId: bData.bundle.id }),
      })
    );
    const buyData = await buyRes.json();
    expect(buyRes.status).toBe(200);
    expect(buyData.chargedUGX).toBe(1500);
    expect(buyData.skippedOwnedCount).toBe(1);
    expect(buyData.unlockedDocumentIds).toEqual([lecDocs[1].id]);

    // Buying again when all items are now owned -> must reject 400
    const buyAgainRes = await postWallet(
      new NextRequest("http://localhost:3000/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: stuCookie },
        body: JSON.stringify({ action: "purchase_bundle", bundleId: bData.bundle.id }),
      })
    );
    expect(buyAgainRes.status).toBe(400);

    // 3. Promotions: create 20% promo then block overlapping promo (prevent stacking)
    const now = new Date();
    const nextWeek = new Date(Date.now() + 7 * 86400000);
    const p1Res = await postWorkspace(
      new NextRequest("http://localhost:3000/api/lecturer/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: lecCookie },
        body: JSON.stringify({
          action: "create_promotion",
          title: "Midterm Flash Promo",
          targetType: "document",
          targetId: lecDocs[0].id,
          discountType: "percent",
          discountValue: 20,
          startsAt: now.toISOString(),
          endsAt: nextWeek.toISOString(),
        }),
      })
    );
    expect(p1Res.status).toBe(200);

    const p2Res = await postWorkspace(
      new NextRequest("http://localhost:3000/api/lecturer/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: lecCookie },
        body: JSON.stringify({
          action: "create_promotion",
          title: "Overlapping Stack Attempt",
          targetType: "document",
          targetId: lecDocs[0].id,
          discountType: "percent",
          discountValue: 10,
          startsAt: now.toISOString(),
          endsAt: nextWeek.toISOString(),
        }),
      })
    );
    expect(p2Res.status).toBe(409);

    // 4. Analytics GET returns real numbers
    const getRes = await getWorkspace(
      new NextRequest("http://localhost:3000/api/lecturer/workspace?range=30d", {
        headers: { cookie: lecCookie },
      })
    );
    expect(getRes.status).toBe(200);
    const getData = await getRes.json();
    expect(getData.analytics).toBeDefined();
    expect(Array.isArray(getData.bundles)).toBe(true);
  });

  it("allows lecturer verification via institutional email or staff directory without mandatory Staff ID", async () => {
    const email = `lec-alt-ver-${Date.now()}@mak.ac.ug`;
    const u = registerUser({
      email,
      password: "Password123",
      fullName: "Alt Verify Lecturer",
      role: "lecturer",
    });
    const cookie = cookieFor({ id: u.id, role: "lecturer", email: u.email, fullName: u.fullName });

    const formData = new FormData();
    formData.append("userId", u.id);
    formData.append("role", "lecturer");
    formData.append("institutionId", "inst-mak");
    formData.append("faculty", "Computing");
    formData.append("department", "Software Engineering");
    formData.append("teachingRole", "Lecturer");
    formData.append("coursesTaught", "CSC2101");
    formData.append("verificationMethod", "staff_directory");
    formData.append("staffDirectoryUrl", "https://mak.ac.ug/staff/alt-lecturer");

    const res = await postVerify(
      new NextRequest("http://localhost:3000/api/auth/verify-account", {
        method: "POST",
        headers: { cookie },
        body: formData,
      })
    );
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.verificationStatus).toBe("pending_verification");
  });
});
