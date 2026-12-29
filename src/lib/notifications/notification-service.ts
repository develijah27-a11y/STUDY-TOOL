import { dbStore, NotificationItem } from "@/lib/db/in-memory-store";
import {
  buildLecturerSaleEmailHtml,
  buildPurchaseReceiptEmailHtml,
  buildSupportTicketEmailHtml,
  buildVerificationStatusEmailHtml,
  buildWalletReceiptEmailHtml,
  buildWelcomeEmailHtml,
  escapeHtml,
  getAppBaseUrl,
  renderEducateEmailLayout,
} from "@/lib/notifications/email-templates";

export interface TransactionalNotificationInput {
  userId: string;
  title: string;
  message: string;
  category: NotificationItem["category"];
  severity?: NotificationItem["severity"];
  actionUrl?: string;
  email?: string;
}

function recordInAppNotification(input: {
  userId: string;
  title: string;
  message: string;
  category: NotificationItem["category"];
  severity?: NotificationItem["severity"];
  actionUrl?: string;
}): NotificationItem {
  const item: NotificationItem = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: input.userId,
    title: input.title,
    message: input.message,
    category: input.category,
    severity: input.severity || "info",
    actionUrl: input.actionUrl,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  dbStore.notifications.unshift(item);
  return item;
}

export async function dispatchResendEmail(params: {
  to?: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ sent: boolean; error?: string }> {
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey || !params.to || process.env.VITEST) {
    return { sent: false };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || "Educate <onboarding@resend.dev>",
        to: [params.to],
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn("[Notification Service] Resend API error:", res.status, errText);
      return { sent: false, error: errText };
    }

    return { sent: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Email dispatch failed";
    console.warn("[Notification Service] Email dispatch failed:", err);
    return { sent: false, error: message };
  }
}

/**
 * Records an in-app notification and dispatches an Educate-branded email via Resend
 * when RESEND_API_KEY is configured in the environment.
 */
export async function sendTransactionalNotification(
  input: TransactionalNotificationInput
): Promise<NotificationItem> {
  const item = recordInAppNotification(input);
  const baseUrl = getAppBaseUrl();
  const ctaUrl = input.actionUrl
    ? input.actionUrl.startsWith("http")
      ? input.actionUrl
      : `${baseUrl}${input.actionUrl.startsWith("/") ? "" : "/"}${input.actionUrl}`
    : baseUrl;

  const html = renderEducateEmailLayout({
    badge: input.category.toUpperCase(),
    title: input.title,
    tone:
      input.severity === "error" || input.severity === "critical"
        ? "red"
        : input.severity === "warning"
          ? "gold"
          : "emerald",
    bodyHtml: `<p style="margin:0;">${escapeHtml(input.message)}</p>`,
    ctaLabel: "Open Educate",
    ctaUrl,
  });

  await dispatchResendEmail({
    to: input.email,
    subject: `[Educate] ${input.title}`,
    text: `${input.title}\n\n${input.message}\n\nOpen: ${ctaUrl}`,
    html,
  });

  return item;
}

export async function sendWelcomeEmail(params: {
  userId: string;
  email: string;
  fullName: string;
  role: "student" | "lecturer" | "admin" | "co_admin";
  institutionName?: string;
}): Promise<NotificationItem> {
  const isLecturer = params.role === "lecturer";
  const title = isLecturer
    ? "Welcome to Educate — Lecturer Application Received"
    : "Welcome to Educate!";
  const message = isLecturer
    ? `Hello ${params.fullName}, thank you for applying as an educator on Educate. Submit your staff credentials to start publishing.`
    : `Hello ${params.fullName}, your Educate student account is ready! Explore course units, preview pages free, and study offline.`;

  const item = recordInAppNotification({
    userId: params.userId,
    title,
    message,
    category: "verification",
    severity: "success",
    actionUrl: isLecturer ? "/lecturer/dashboard" : "/student/dashboard",
  });

  await dispatchResendEmail({
    to: params.email,
    subject: title,
    text: message,
    html: buildWelcomeEmailHtml({
      fullName: params.fullName,
      role: params.role,
      institutionName: params.institutionName,
    }),
  });

  return item;
}

export interface PurchaseReceiptEmailInput {
  userId: string;
  studentName: string;
  studentEmail?: string;
  documentId: string;
  documentTitle: string;
  institutionName?: string;
  courseName?: string;
  lecturerName?: string;
  receiptReference: string;
  orderNumber: string;
  amountUGX: number;
  purchasedAt: string;
}

/**
 * Dispatches an official itemized HTML purchase receipt email via Resend
 * and records an in-app notification for the student.
 */
export async function sendPurchaseReceiptEmail(
  input: PurchaseReceiptEmailInput
): Promise<NotificationItem> {
  const item = recordInAppNotification({
    userId: input.userId,
    title: "Official Purchase Receipt",
    message: `Payment confirmed for "${input.documentTitle}" (UGX ${input.amountUGX.toLocaleString()}). Receipt: ${input.receiptReference}.`,
    category: "purchase",
    severity: "success",
    actionUrl: `/student/read/${encodeURIComponent(input.documentId)}`,
  });

  const readUrl = `${getAppBaseUrl()}/student/read/${encodeURIComponent(input.documentId)}`;

  await dispatchResendEmail({
    to: input.studentEmail,
    subject: `[Educate Receipt ${input.receiptReference}] ${input.documentTitle}`,
    text: `Payment Confirmed\nReceipt: ${input.receiptReference}\nOrder: ${input.orderNumber}\nMaterial: ${input.documentTitle}\nTotal Paid: UGX ${input.amountUGX.toLocaleString()}\nOpen Reader: ${readUrl}`,
    html: buildPurchaseReceiptEmailHtml(input),
  });

  return item;
}

export async function sendWalletReceiptEmail(params: {
  userId: string;
  recipientEmail?: string;
  recipientName: string;
  type: "deposit" | "withdrawal" | "payout";
  providerLabel: string;
  reference: string;
  amountUGX: number;
  newBalanceUGX?: number;
  timestamp: string;
}): Promise<NotificationItem> {
  const actionPath = params.type === "payout" ? "/lecturer/dashboard" : "/student/wallet";
  const actionUrl = `${getAppBaseUrl()}${actionPath}`;
  const titleMap = {
    deposit: "Wallet Top-Up Confirmed",
    withdrawal: "Wallet Withdrawal Initiated",
    payout: "Mobile Money Payout Requested",
  };
  const messageMap = {
    deposit: `Your ${params.providerLabel} deposit of UGX ${params.amountUGX.toLocaleString()} (Ref: ${params.reference}) is now available in your Educate wallet.`,
    withdrawal: `Your ${params.providerLabel} withdrawal of UGX ${params.amountUGX.toLocaleString()} (Ref: ${params.reference}) is being processed.`,
    payout: `Your payout request of UGX ${params.amountUGX.toLocaleString()} (Ref: ${params.reference}) is queued for Mobile Money settlement.`,
  };

  const item = recordInAppNotification({
    userId: params.userId,
    title: titleMap[params.type],
    message: messageMap[params.type],
    category: params.type === "payout" ? "payout" : "wallet",
    severity: "success",
    actionUrl: actionPath,
  });

  await dispatchResendEmail({
    to: params.recipientEmail,
    subject: `[Educate ${params.reference}] ${titleMap[params.type]}`,
    text: `${titleMap[params.type]}\n${messageMap[params.type]}\nView Wallet: ${actionUrl}`,
    html: buildWalletReceiptEmailHtml({
      recipientName: params.recipientName,
      type: params.type,
      providerLabel: params.providerLabel,
      reference: params.reference,
      amountUGX: params.amountUGX,
      newBalanceUGX: params.newBalanceUGX,
      timestamp: params.timestamp,
      actionUrl,
    }),
  });

  return item;
}

export async function sendLecturerSaleEmail(params: {
  lecturerUserId: string;
  lecturerEmail?: string;
  lecturerName: string;
  documentTitle: string;
  orderNumber: string;
  grossAmountUGX: number;
  lecturerEarningsUGX: number;
  newBalanceUGX?: number;
  purchasedAt: string;
}): Promise<NotificationItem> {
  const title = "New Publication Sale";
  const message = `A student purchased "${params.documentTitle}". UGX ${params.lecturerEarningsUGX.toLocaleString()} has been credited to your wallet.`;

  const item = recordInAppNotification({
    userId: params.lecturerUserId,
    title,
    message,
    category: "wallet",
    severity: "success",
    actionUrl: "/lecturer/dashboard",
  });

  await dispatchResendEmail({
    to: params.lecturerEmail,
    subject: `[Educate Sale] +UGX ${params.lecturerEarningsUGX.toLocaleString()} — ${params.documentTitle}`,
    text: `${message}\nOrder: ${params.orderNumber}`,
    html: buildLecturerSaleEmailHtml(params),
  });

  return item;
}

export async function sendVerificationStatusEmail(params: {
  userId: string;
  email?: string;
  fullName: string;
  role: "student" | "lecturer";
  status: "submitted" | "verified" | "rejected" | "under_review";
  title: string;
  message: string;
  rejectionReason?: string;
}): Promise<NotificationItem> {
  const item = recordInAppNotification({
    userId: params.userId,
    title: params.title,
    message: params.message,
    category: "verification",
    severity: params.status === "rejected" ? "warning" : params.status === "verified" ? "success" : "info",
    actionUrl: params.role === "lecturer" ? "/lecturer/dashboard" : "/student/dashboard",
  });

  await dispatchResendEmail({
    to: params.email,
    subject: `[Educate] ${params.title}`,
    text: `${params.title}\n\n${params.message}${params.rejectionReason ? `\nReason: ${params.rejectionReason}` : ""}`,
    html: buildVerificationStatusEmailHtml({
      fullName: params.fullName,
      role: params.role,
      status: params.status,
      detailMessage: params.message,
      rejectionReason: params.rejectionReason,
    }),
  });

  return item;
}

export async function sendSupportTicketEmail(params: {
  userId: string;
  email?: string;
  ticketNumber: string;
  category: string;
  subject: string;
  rolePath?: "student" | "lecturer";
}): Promise<NotificationItem> {
  const title = `Support Ticket Received (${params.ticketNumber})`;
  const message = `We received your ${params.category.replace(/_/g, " ")} report: "${params.subject}". Our team will review it shortly.`;

  const item = recordInAppNotification({
    userId: params.userId,
    title,
    message,
    category:
      params.category === "payment_issue"
        ? "wallet"
        : params.category === "lecturer_verification"
          ? "verification"
          : "moderation",
    actionUrl: params.rolePath === "lecturer" ? "/lecturer/support" : "/student/support",
  });

  await dispatchResendEmail({
    to: params.email,
    subject: `[Educate] ${title}`,
    text: `${title}\n${message}`,
    html: buildSupportTicketEmailHtml(params),
  });

  return item;
}
