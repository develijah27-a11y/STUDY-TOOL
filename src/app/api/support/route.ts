import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { verifySessionToken, findUserById } from "@/lib/auth/user-store";
import { sendTransactionalNotification } from "@/lib/notifications/notification-service";
import { SupportTicket } from "@/types/domain";

const VALID_CATEGORIES = new Set<SupportTicket["category"]>([
  "payment_issue",
  "document_access",
  "lecturer_verification",
  "technical_bug",
  "general",
]);

const VALID_PRIORITIES = new Set<SupportTicket["priority"]>([
  "low",
  "normal",
  "high",
  "urgent",
]);

function resolveRequestUser(req: NextRequest, fallbackUserId?: string) {
  const sessionCookie = req.cookies.get("somaug_session")?.value;
  if (sessionCookie) {
    const tokenUser = verifySessionToken(sessionCookie);
    if (tokenUser) {
      return findUserById(tokenUser.id) || tokenUser;
    }
  }
  if (fallbackUserId) {
    return findUserById(fallbackUserId) || null;
  }
  return null;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const queryUserId = searchParams.get("userId") || undefined;
  const user = resolveRequestUser(req, queryUserId);
  const targetUserId = user?.id || queryUserId;

  if (!targetUserId) {
    return NextResponse.json({ success: true, tickets: [] });
  }

  const tickets = dbStore.supportTickets
    .filter(
      (t) =>
        t.userId === targetUserId ||
        (user?.email && t.userEmail.toLowerCase() === user.email.toLowerCase())
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return NextResponse.json({ success: true, tickets });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const user = resolveRequestUser(req, body.userId);

    const userId = user?.id || String(body.userId || "").trim() || `guest-${Date.now()}`;
    const userEmail = user?.email || String(body.userEmail || "").trim() || "user@somaug.ac.ug";
    const userName = user?.fullName || String(body.userName || "").trim() || "SomaUG User";

    const subject = String(body.subject || "").trim();
    const message = String(body.message || "").trim();
    const relatedEntityId = body.relatedEntityId ? String(body.relatedEntityId).trim() : undefined;

    if (subject.length < 3) {
      return NextResponse.json(
        { error: "Please enter a brief subject for your issue (at least 3 characters)." },
        { status: 400 }
      );
    }

    if (message.length < 10) {
      return NextResponse.json(
        { error: "Please describe what happened in a bit more detail (at least 10 characters)." },
        { status: 400 }
      );
    }

    const category: SupportTicket["category"] = VALID_CATEGORIES.has(body.category)
      ? body.category
      : "general";

    const priority: SupportTicket["priority"] = VALID_PRIORITIES.has(body.priority)
      ? body.priority
      : "normal";

    const now = new Date().toISOString();
    const ticketNumber = `TK-${new Date().getFullYear()}-${String(
      dbStore.supportTickets.length + 101
    ).padStart(3, "0")}`;

    const newTicket: SupportTicket = {
      id: `ticket-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ticketNumber,
      userId,
      userEmail,
      userName,
      category,
      subject,
      message,
      status: "open",
      priority,
      relatedEntityId,
      createdAt: now,
      updatedAt: now,
    };

    dbStore.supportTickets.unshift(newTicket);

    // Best-effort notification without blocking ticket submission
    const notifCategory =
      category === "payment_issue"
        ? "wallet"
        : category === "lecturer_verification"
          ? "verification"
          : "moderation";

    await Promise.race([
      sendTransactionalNotification({
        userId,
        email: userEmail,
        category: notifCategory,
        title: `Support Ticket Received (${ticketNumber})`,
        message: `We received your ${category.replace(/_/g, " ")} report: "${subject}". Our team will review it shortly.`,
      }).catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 250)),
    ]);

    return NextResponse.json({
      success: true,
      ticket: newTicket,
      message: `Issue submitted (${ticketNumber}). Our support team has received it.`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to submit support ticket";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
