"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useRealtimeNotifications } from "./RealtimeNotificationProvider";
import { useMobileBackOverlay } from "@/hooks/use-mobile-back-nav";

export function NotificationBellButton() {
  const router = useRouter();
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
  } = useRealtimeNotifications();
  const [open, setOpen] = useState(false);

  useMobileBackOverlay(open, () => setOpen(false), "mktf-notification-drawer");

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800 shadow-sm hover:bg-slate-50 cursor-pointer"
      >
        <span className="text-base">🔔</span>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] z-50 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="mt-2 max-h-80 overflow-y-auto space-y-1.5">
            {notifications.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No updates yet.</div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => {
                    markAsRead(n.id);
                    setOpen(false);
                    if (n.action_url) router.push(n.action_url);
                  }}
                  className={`rounded-xl p-2.5 text-xs cursor-pointer transition ${
                    n.is_read
                      ? "bg-slate-50 text-slate-500"
                      : n.sound_preset === "celebration"
                      ? "bg-amber-50 border border-amber-200 text-slate-900"
                      : "bg-emerald-50/60 text-slate-900"
                  }`}
                >
                  <div className="font-bold text-slate-900">{n.title}</div>
                  <div className="mt-0.5 text-[11px] leading-snug">{n.body}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
