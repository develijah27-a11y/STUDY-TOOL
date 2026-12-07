import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/lib/db/in-memory-store";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");

  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  const items = dbStore.notifications
    .filter((n) => n.userId === userId)
    .slice(0, 30);

  const unreadCount = items.filter((n) => !n.isRead).length;

  return NextResponse.json({
    success: true,
    unreadCount,
    notifications: items,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, userId, notificationId } = body;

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
