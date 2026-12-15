"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Bell, CheckCheck } from "lucide-react";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export default function StudentNotificationsPage() {
  const [userId, setUserId] = useState<string>("");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async (uid: string) => {
    if (!uid) {
      setLoading(false);
      return;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`/api/notifications?userId=${encodeURIComponent(uid)}`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        setItems(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch {
      // Keep UI responsive on slow/offline network
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let uid = "";
    try {
      const cached = localStorage.getItem("somaug_user_session");
      if (cached) {
        const u = JSON.parse(cached);
        uid = u.id || "";
        setUserId(uid);
      }
    } catch { }
    loadNotifications(uid);
  }, [loadNotifications]);

  const markAllRead = async () => {
    if (!userId) return;
    setUnreadCount(0);
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_all_read", userId }),
      });
    } catch { }
  };

  return (
    <div className="container mx-auto max-w-3xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Notifications
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {unreadCount > 0 ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}` : "All caught up"}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-700 hover:bg-sky-800 px-4 py-2 text-xs font-bold text-white shadow-sky-soft transition self-start sm:self-auto"
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      <div className="rounded-2xl glass-card overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Loading notifications...
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Bell className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" aria-hidden="true" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No notifications yet</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Purchase receipts, wallet updates, and study alerts will appear here.
            </p>
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`p-4 sm:p-5 space-y-1.5 ${
                n.isRead ? "bg-transparent" : "bg-sky-500/10 dark:bg-sky-400/10"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  {n.title}
                </span>
                <span className="text-[11px] font-bold uppercase text-orange-600 dark:text-orange-400 shrink-0">
                  {n.category}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {n.message}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
