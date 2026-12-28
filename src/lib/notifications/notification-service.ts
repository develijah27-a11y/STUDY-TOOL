import { dbStore, NotificationItem } from "@/lib/db/in-memory-store";

export interface TransactionalNotificationInput {
  userId: string;
  title: string;
  message: string;
  category: NotificationItem["category"];
  severity?: NotificationItem["severity"];
  actionUrl?: string;
  email?: string;
}

function buildEmailHtml(title: string, message: string, category: string): string {
  const badgeLabel = category.toUpperCase();
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f8fafc; padding:32px 16px;">
      <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:16px; overflow:hidden; border:1px solid #e2e8f0;">
        <div style="background:linear-gradient(135deg, #0284c7 0%, #0369a1 100%); padding:24px 28px; color:#ffffff;">
          <div style="font-size:12px; font-weight:800; letter-spacing:0.08em; color:#fdba74; text-transform:uppercase;">
            SomaUG Academic • ${badgeLabel}
          </div>
          <h1 style="margin:6px 0 0; font-size:20px; font-weight:800; color:#ffffff;">
            ${title}
          </h1>
        </div>
        <div style="padding:24px 28px; color:#334155; font-size:14px; line-height:1.6;">
          <p style="margin:0 0 16px;">${message}</p>
          <a href="${process.env.NEXT_PUBLIC_APP_URL || "https://study-tool-lime.vercel.app"}"
             style="display:inline-block; background:#ea580c; color:#ffffff; text-decoration:none; font-weight:700; font-size:13px; padding:10px 18px; border-radius:10px;">
            Open SomaUG Academic
          </a>
        </div>
        <div style="padding:14px 28px; background:#f1f5f9; color:#64748b; font-size:11px;">
          SomaUG Academic Marketplace • Authentic Ugandan University &amp; Vocational Study Notes
        </div>
      </div>
    </div>
  `;
}

/**
 * Records an in-app notification and dispatches an email via Resend
 * when RESEND_API_KEY is configured in the environment.
 */
export async function sendTransactionalNotification(
  input: TransactionalNotificationInput
): Promise<NotificationItem> {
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

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey && input.email && !process.env.VITEST) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from:
            process.env.RESEND_FROM_EMAIL ||
            "SomaUG Academic <onboarding@resend.dev>",
          to: [input.email],
          subject: `[SomaUG] ${input.title}`,
          text: input.message,
          html: buildEmailHtml(input.title, input.message, input.category),
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        console.warn("[Notification Service] Resend API error:", res.status, errText);
      }
    } catch (err) {
      console.warn("[Notification Service] Email dispatch failed:", err);
    }
  }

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
  const item: NotificationItem = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: input.userId,
    title: "Official Purchase Receipt",
    message: `Payment confirmed for "${input.documentTitle}" (UGX ${input.amountUGX.toLocaleString()}). Receipt: ${input.receiptReference}.`,
    category: "purchase",
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  dbStore.notifications.unshift(item);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://study-tool-lime.vercel.app";
  const readUrl = `${appUrl}/student/read/${encodeURIComponent(input.documentId)}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f1f5f9; padding:32px 16px;">
      <div style="max-width:600px; margin:0 auto; background:#ffffff; border-radius:18px; overflow:hidden; border:1px solid #e2e8f0; box-shadow:0 8px 24px rgba(15,23,42,0.06);">
        <div style="background:linear-gradient(135deg, #0284c7 0%, #0369a1 100%); padding:26px 30px; color:#ffffff;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:12px; font-weight:800; letter-spacing:0.08em; color:#fdba74; text-transform:uppercase;">
              SomaUG Academic • Official Receipt
            </span>
          </div>
          <h1 style="margin:8px 0 4px; font-size:22px; font-weight:800; color:#ffffff;">
            Payment Confirmed
          </h1>
          <p style="margin:0; font-size:13px; color:#e0f2fe;">
            Thank you, ${input.studentName}. Your study material is now unlocked for online and encrypted offline access.
          </p>
        </div>

        <div style="padding:26px 30px; color:#1e293b; font-size:13px; line-height:1.6;">
          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px 18px; margin-bottom:20px;">
            <div style="font-size:11px; text-transform:uppercase; font-weight:700; color:#64748b; margin-bottom:4px;">
              Unlocked Publication
            </div>
            <div style="font-size:16px; font-weight:800; color:#0f172a;">
              ${input.documentTitle}
            </div>
            <div style="font-size:12px; color:#475569; margin-top:4px;">
              ${[input.institutionName, input.courseName, input.lecturerName].filter(Boolean).join(" &bull; ")}
            </div>
          </div>

          <table style="width:100%; border-collapse:collapse; font-size:13px; margin-bottom:22px;">
            <tr>
              <td style="padding:8px 0; color:#64748b; border-bottom:1px solid #f1f5f9;">Receipt Reference</td>
              <td style="padding:8px 0; font-weight:700; color:#0f172a; text-align:right; font-family:monospace; border-bottom:1px solid #f1f5f9;">${input.receiptReference}</td>
            </tr>
            <tr>
              <td style="padding:8px 0; color:#64748b; border-bottom:1px solid #f1f5f9;">Order Number</td>
              <td style="padding:8px 0; font-weight:600; color:#0f172a; text-align:right; font-family:monospace; border-bottom:1px solid #f1f5f9;">${input.orderNumber}</td>
            </tr>
            <tr>
              <td style="padding:8px 0; color:#64748b; border-bottom:1px solid #f1f5f9;">Payment Method</td>
              <td style="padding:8px 0; font-weight:600; color:#0f172a; text-align:right; border-bottom:1px solid #f1f5f9;">SomaUG Wallet (Mobile Money)</td>
            </tr>
            <tr>
              <td style="padding:8px 0; color:#64748b; border-bottom:1px solid #f1f5f9;">Date &amp; Time</td>
              <td style="padding:8px 0; font-weight:600; color:#0f172a; text-align:right; border-bottom:1px solid #f1f5f9;">${new Date(input.purchasedAt).toLocaleString("en-UG", { timeZone: "Africa/Kampala" })} EAT</td>
            </tr>
            <tr>
              <td style="padding:12px 0 4px; font-weight:800; color:#0f172a; font-size:14px;">Total Amount Paid</td>
              <td style="padding:12px 0 4px; font-weight:900; color:#ea580c; text-align:right; font-size:17px;">UGX ${input.amountUGX.toLocaleString()}</td>
            </tr>
          </table>

          <div style="text-align:center;">
            <a href="${readUrl}"
               style="display:inline-block; background:#0284c7; color:#ffffff; text-decoration:none; font-weight:700; font-size:13px; padding:12px 24px; border-radius:10px;">
              Open Study Material in Reader &rarr;
            </a>
          </div>
        </div>

        <div style="padding:16px 30px; background:#f8fafc; border-top:1px solid #e2e8f0; color:#64748b; font-size:11px; line-height:1.5;">
          Licensed for personal academic use by ${input.studentName}${input.studentEmail ? ` (${input.studentEmail})` : ""}.<br/>
          Questions about this transaction? Reply or visit our support page.
        </div>
      </div>
    </div>
  `;

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey && input.studentEmail && !process.env.VITEST) {
    try {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from:
            process.env.RESEND_FROM_EMAIL ||
            "SomaUG Academic <onboarding@resend.dev>",
          to: [input.studentEmail],
          subject: `[SomaUG Receipt ${input.receiptReference}] ${input.documentTitle}`,
          text: `Payment Confirmed\nReceipt: ${input.receiptReference}\nOrder: ${input.orderNumber}\nMaterial: ${input.documentTitle}\nTotal Paid: UGX ${input.amountUGX.toLocaleString()}\nOpen Reader: ${readUrl}`,
          html,
        }),
      });
    } catch (err) {
      console.warn("[Notification Service] Purchase receipt email failed:", err);
    }
  }

  return item;
}
