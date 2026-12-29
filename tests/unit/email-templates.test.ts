import { describe, it, expect } from "vitest";
import {
  buildWelcomeEmailHtml,
  buildPurchaseReceiptEmailHtml,
  buildWalletReceiptEmailHtml,
  buildLecturerSaleEmailHtml,
  buildVerificationStatusEmailHtml,
  buildSupportTicketEmailHtml,
} from "@/lib/notifications/email-templates";
import {
  sendWelcomeEmail,
  sendWalletReceiptEmail,
  sendLecturerSaleEmail,
} from "@/lib/notifications/notification-service";
import { dbStore } from "@/lib/db/in-memory-store";

describe("Educate Resend Email Templates & Notification Service", () => {
  it("renders welcome emails for students and lecturers with Educate branding and escapes HTML", () => {
    const studentHtml = buildWelcomeEmailHtml({
      fullName: 'Grace <script>alert("x")</script>',
      role: "student",
      institutionName: "Makerere University",
    });
    expect(studentHtml).toContain("Welcome to Educate!");
    expect(studentHtml).toContain("Makerere University");
    expect(studentHtml).toContain("/student/dashboard");
    expect(studentHtml).not.toContain("<script>");

    const lecturerHtml = buildWelcomeEmailHtml({
      fullName: "Dr. Hannington",
      role: "lecturer",
    });
    expect(lecturerHtml).toContain("Application Received");
    expect(lecturerHtml).toContain("/lecturer/dashboard");
  });

  it("renders itemized purchase, wallet, lecturer sale, verification, and support ticket templates", () => {
    const purchaseHtml = buildPurchaseReceiptEmailHtml({
      studentName: "Grace Namukasa",
      studentEmail: "grace@students.mak.ac.ug",
      documentId: "doc-123",
      documentTitle: "Data Structures & Algorithms",
      institutionName: "Makerere University",
      courseName: "CSC2101",
      lecturerName: "Dr. Hannington",
      receiptReference: "RCPT-2026-001",
      orderNumber: "ORD-2026-001",
      amountUGX: 8000,
      purchasedAt: "2026-12-29T09:00:00.000Z",
    });
    expect(purchaseHtml).toContain("Official Purchase Receipt");
    expect(purchaseHtml).toContain("RCPT-2026-001");
    expect(purchaseHtml).toContain("UGX 8,000");
    expect(purchaseHtml).toContain("/student/read/doc-123");

    const walletHtml = buildWalletReceiptEmailHtml({
      recipientName: "Grace Namukasa",
      type: "deposit",
      providerLabel: "MTN Mobile Money",
      reference: "DEP-991",
      amountUGX: 15000,
      newBalanceUGX: 25000,
      timestamp: "2026-12-29T09:00:00.000Z",
      actionUrl: "https://study-tool-lime.vercel.app/student/wallet",
    });
    expect(walletHtml).toContain("Wallet Top-Up Confirmed");
    expect(walletHtml).toContain("UGX 15,000");
    expect(walletHtml).toContain("UGX 25,000");

    const saleHtml = buildLecturerSaleEmailHtml({
      lecturerName: "Dr. Hannington",
      documentTitle: "Data Structures & Algorithms",
      orderNumber: "ORD-2026-001",
      grossAmountUGX: 8000,
      lecturerEarningsUGX: 6800,
      newBalanceUGX: 6800,
      purchasedAt: "2026-12-29T09:00:00.000Z",
    });
    expect(saleHtml).toContain("You Made a Sale!");
    expect(saleHtml).toContain("UGX 6,800");

    const verHtml = buildVerificationStatusEmailHtml({
      fullName: "Dr. Hannington",
      role: "lecturer",
      status: "rejected",
      detailMessage: "Document was blurry.",
      rejectionReason: "Please upload a clearer Staff ID.",
    });
    expect(verHtml).toContain("Verification Update Required");
    expect(verHtml).toContain("Please upload a clearer Staff ID.");

    const supportHtml = buildSupportTicketEmailHtml({
      ticketNumber: "SUP-2026-11",
      category: "payment_issue",
      subject: "Deposit delay",
      rolePath: "student",
    });
    expect(supportHtml).toContain("SUP-2026-11");
    expect(supportHtml).toContain("/student/support");
  });

  it("records in-app notifications when dispatching welcome, wallet, and sale emails", async () => {
    const before = dbStore.notifications.length;
    await sendWelcomeEmail({
      userId: "u-email-1",
      email: "student@mak.ac.ug",
      fullName: "Grace",
      role: "student",
    });
    await sendWalletReceiptEmail({
      userId: "u-email-1",
      recipientEmail: "student@mak.ac.ug",
      recipientName: "Grace",
      type: "withdrawal",
      providerLabel: "Airtel Money",
      reference: "WD-123",
      amountUGX: 5000,
      timestamp: new Date().toISOString(),
    });
    await sendLecturerSaleEmail({
      lecturerUserId: "u-lec-1",
      lecturerEmail: "lec@mak.ac.ug",
      lecturerName: "Dr. Hannington",
      documentTitle: "Algorithms",
      orderNumber: "ORD-123",
      grossAmountUGX: 10000,
      lecturerEarningsUGX: 8500,
      purchasedAt: new Date().toISOString(),
    });
    expect(dbStore.notifications.length).toBe(before + 3);
  });
});
