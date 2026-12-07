import { dbStore, NotificationItem } from "@/lib/db/in-memory-store";

export interface TransactionalNotificationInput {
  userId: string;
  title: string;
  message: string;
  category: NotificationItem["category"];
  email?: string;
}

/**
 * Records an in-app notification and optionally dispatches an email via Resend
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
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || "SomaUG Academic <notifications@somaug.org>",
          to: [input.email],
          subject: input.title,
          text: input.message,
        }),
      });
    } catch (err) {
      console.warn("[Notification Service] Email dispatch failed:", err);
    }
  }

  return item;
}
