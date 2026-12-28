import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";
import { findUserById } from "@/lib/auth/user-store";
import { getAuthenticatedRequestUser } from "@/lib/auth/request-session";

export async function GET(req: NextRequest) {
  const sessionUser = await getAuthenticatedRequestUser(req);
  if (!sessionUser) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const requestedUserId = searchParams.get("userId");

  if (requestedUserId && requestedUserId !== sessionUser.id && sessionUser.role !== "admin") {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const userId = sessionUser.id;

  const storedItems = dbStore.notifications.filter((n) => n.userId === userId);
  const user = findUserById(userId);
  const dynamicItems = [...storedItems];

  // Ensure every dashboard receives useful, actionable notifications
  if (user) {
    if (user.role === "student") {
      if (user.verificationStatus !== "verified" && !dynamicItems.some((n) => n.id === `sys-verify-${userId}`)) {
        dynamicItems.unshift({
          id: `sys-verify-${userId}`,
          userId,
          title: "Account Verification",
          message:
            user.verificationStatus === "pending_verification"
              ? "Your student verification is currently under review."
              : "Verify your university registration number and Student ID under Profile.",
          category: "verification",
          severity: "warning",
          actionUrl: "/student/profile",
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
      const userOrders = dbStore.orders.filter((o) => o.studentId === userId && o.status === "completed");
      if (userOrders.length > 0 && !dynamicItems.some((n) => n.id === `sys-rev-${userId}`)) {
        dynamicItems.push({
          id: `sys-rev-${userId}`,
          userId,
          title: "Offline Revision Ready",
          message: `You have ${userOrders.length} unlocked publication${userOrders.length === 1 ? "" : "s"} in My Library ready to download for offline reading.`,
          category: "purchase",
          severity: "success",
          actionUrl: "/student/library",
          isRead: true,
          createdAt: new Date().toISOString(),
        });
      }
    } else if (user.role === "lecturer") {
      if (user.verificationStatus !== "verified" && !dynamicItems.some((n) => n.id === `sys-lverify-${userId}`)) {
        dynamicItems.unshift({
          id: `sys-lverify-${userId}`,
          userId,
          title: "Lecturer Verification",
          message:
            user.verificationStatus === "pending_verification"
              ? "Your lecturer credentials are under review by the academic team."
              : "Complete your lecturer verification to publish study materials.",
          category: "verification",
          severity: "warning",
          actionUrl: "/lecturer/verify",
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
    } else if (user.role === "admin") {
      const pendingPayouts = dbStore.payoutBatches.filter(
        (b) => b.status === "draft" || b.status === "processing"
      ).length;
      if (pendingPayouts > 0 && !dynamicItems.some((n) => n.id === `sys-admin-payouts`)) {
        dynamicItems.unshift({
          id: `sys-admin-payouts`,
          userId,
          title: "Pending Lecturer Payouts",
          message: `${pendingPayouts} lecturer withdrawal batch${pendingPayouts === 1 ? "" : "es"} awaiting review.`,
          category: "payout",
          severity: "info",
          actionUrl: "/admin/dashboard?tab=payouts",
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  const items = dynamicItems.slice(0, 30);
  const unreadCount = items.filter((n) => !n.isRead).length;

  return NextResponse.json({
    success: true,
    unreadCount,
    notifications: items,
  });
}

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getAuthenticatedRequestUser(req);
    if (!sessionUser) {
      return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
    }

    const body = await req.json();
    const { action, userId: requestedUserId, notificationId } = body;
    if (requestedUserId && requestedUserId !== sessionUser.id && sessionUser.role !== "admin") {
      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    const userId = sessionUser.id;

    if (action === "mark_read" && notificationId) {
      const target = dbStore.notifications.find(
        (n) => n.id === notificationId && (!userId || n.userId === userId)
      );
      if (target) target.isRead = true;
      return NextResponse.json({ success: true });
    }

    if (action === "mark_all_read" && userId) {
      for (const n of dbStore.notifications) {
        if (n.userId === userId) n.isRead = true;
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "UNKNOWN_ACTION" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Notification error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
