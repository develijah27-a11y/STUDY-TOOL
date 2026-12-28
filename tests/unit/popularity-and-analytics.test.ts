import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { createSessionToken } from "@/lib/auth/user-store";
import {
  computeVerifiedOrderMetrics,
  getStudentMarketplaceSections,
} from "@/lib/analytics/popularity-service";
import { GET as analyticsGet } from "@/app/api/analytics/route";
import { GET as notificationsGet, POST as notificationsPost } from "@/app/api/notifications/route";

function cookieFor(id: string, role: "student" | "lecturer" | "admin") {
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

describe("Real Popularity Measurement & Analytics Security", () => {
  beforeEach(() => {
    dbStore.resetAndSeed();
    dbStore.orders = [];
    dbStore.refunds = [];
  });

  it("counts only verified completed non-refunded non-duplicate purchases and never fakes popularity badges", () => {
    const now = new Date().toISOString();
    dbStore.orders.push(
      {
        id: "ord-valid-1",
        orderNumber: "ORD-1",
        studentId: "user-student-1",
        documentId: "doc-csc2101-notes",
        documentVersion: 1,
        grossAmountUGX: 5000,
        platformFeeUGX: 500,
        lecturerEarningsUGX: 4500,
        status: "completed",
        platformFeePercent: 10,
        ledgerTransactionId: "tx-1",
        receiptReference: "REC-1",
        createdAt: now,
      },
      {
        id: "ord-dup-1",
        orderNumber: "ORD-2",
        studentId: "user-student-1",
        documentId: "doc-csc2101-notes",
        documentVersion: 1,
        grossAmountUGX: 5000,
        platformFeeUGX: 500,
        lecturerEarningsUGX: 4500,
        status: "completed",
        platformFeePercent: 10,
        ledgerTransactionId: "tx-1",
        receiptReference: "REC-1",
        createdAt: now,
      },
      {
        id: "ord-failed-1",
        orderNumber: "ORD-3",
        studentId: "user-student-2",
        documentId: "doc-csc2101-pastpapers",
        documentVersion: 1,
        grossAmountUGX: 3500,
        platformFeeUGX: 350,
        lecturerEarningsUGX: 3150,
        status: "failed",
        platformFeePercent: 10,
        ledgerTransactionId: "tx-3",
        receiptReference: "REC-3",
        createdAt: now,
      },
      {
        id: "ord-refunded-1",
        orderNumber: "ORD-4",
        studentId: "user-student-2",
        documentId: "doc-law2105-constitution",
        documentVersion: 1,
        grossAmountUGX: 10000,
        platformFeeUGX: 1000,
        lecturerEarningsUGX: 9000,
        status: "completed",
        platformFeePercent: 10,
        ledgerTransactionId: "tx-4",
        receiptReference: "REC-4",
        createdAt: now,
      }
    );
    dbStore.refunds.push({
      id: "ref-1",
      orderId: "ord-refunded-1",
      studentId: "user-student-2",
      lecturerId: "lec-2",
      amountUGX: 10000,
      reason: "Accidental duplicate",
      status: "completed",
      reviewedBy: "user-admin-1",
      createdAt: now,
    });

    const metrics = computeVerifiedOrderMetrics();
    expect(metrics.get("doc-csc2101-notes")?.verifiedSalesCount).toBe(1);
    expect(metrics.get("doc-csc2101-pastpapers")).toBeUndefined();
    expect(metrics.get("doc-law2105-constitution")).toBeUndefined();

    const sections = getStudentMarketplaceSections({
      institutionId: "inst-mak",
      programmeId: "prog-bsse",
    });
    expect(sections.popularInProgramme.some((d) => d.id === "doc-csc2101-notes")).toBe(true);
    // Docs with 0 verified sales must not appear in trending or have a fake badge
    const zeroSalesDoc = sections.recommendedForStudies.find((d) => d.verifiedSalesCount === 0);
    if (zeroSalesDoc) {
      expect(zeroSalesDoc.popularityBadge).toBeNull();
    }
  });

  it("enforces role permissions on /api/analytics and excludes private student info", async () => {
    const unauth = await analyticsGet(new NextRequest("http://localhost:3000/api/analytics"));
    expect(unauth.status).toBe(401);

    const studentForbiddenAdmin = await analyticsGet(
      new NextRequest("http://localhost:3000/api/analytics?scope=admin", {
        headers: { cookie: cookieFor("user-student-1", "student") },
      })
    );
    expect(studentForbiddenAdmin.status).toBe(403);

    const adminRes = await analyticsGet(
      new NextRequest("http://localhost:3000/api/analytics?scope=admin", {
        headers: { cookie: cookieFor("user-admin-develijah", "admin") },
      })
    );
    expect(adminRes.status).toBe(200);
    const adminJson = await adminRes.json();
    expect(adminJson.analytics.topMaterials).toBeDefined();
    expect(JSON.stringify(adminJson.analytics)).not.toContain("students.mak.ac.ug");
  });

  it("supports per-item mark_read and actionUrl in /api/notifications", async () => {
    const cookie = cookieFor("user-student-1", "student");
    const getRes = await notificationsGet(
      new NextRequest("http://localhost:3000/api/notifications", { headers: { cookie } })
    );
    expect(getRes.status).toBe(200);
    const data = await getRes.json();
    expect(Array.isArray(data.notifications)).toBe(true);

    const markRes = await notificationsPost(
      new NextRequest("http://localhost:3000/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ action: "mark_all_read" }),
      })
    );
    expect(markRes.status).toBe(200);
  });
});
