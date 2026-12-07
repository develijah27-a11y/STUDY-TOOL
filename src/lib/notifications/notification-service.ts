import { dbStore, NotificationItem } from "@/lib/db/in-memory-store";

export interface TransactionalNotificationInput {
  userId: string;
  title: string;
  message: string;
  category: NotificationItem["category"];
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
