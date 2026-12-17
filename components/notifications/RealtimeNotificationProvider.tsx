"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { NotificationBannerStyle } from "@/lib/notifications/send-notification";

export interface LiveNotificationRecord {
  id: string;
  user_id: string;
  event_type: string;
  sound_preset: NotificationBannerStyle;
  title: string;
  body: string;
  action_url: string | null;
  is_read: boolean;
  created_at: string;
}

interface RealtimeNotificationContextValue {
  notifications: LiveNotificationRecord[];
  unreadCount: number;
  permissionStatus: NotificationPermission | "unsupported";
  requestBrowserPermission: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  showLocalAlert: (params: {
    title: string;
    body: string;
    actionUrl?: string | null;
    style?: NotificationBannerStyle;
  }) => void;
}

const RealtimeNotificationContext = createContext<RealtimeNotificationContextValue | null>(null);

export function RealtimeNotificationProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<LiveNotificationRecord[]>([]);
  const [activeBanner, setActiveBanner] = useState<LiveNotificationRecord | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPermissionStatus("unsupported");
      return;
    }

    setPermissionStatus(window.Notification.permission);

    if (window.Notification.permission !== "default") return;

    const autoEnableOnFirstTap = () => {
      window.removeEventListener("pointerdown", autoEnableOnFirstTap);
      window.removeEventListener("keydown", autoEnableOnFirstTap);
      if (window.Notification.permission === "default") {
        window.Notification.requestPermission()
          .then((res) => setPermissionStatus(res))
          .catch(() => {});
      }
    };

    window.addEventListener("pointerdown", autoEnableOnFirstTap, { once: true, passive: true });
    window.addEventListener("keydown", autoEnableOnFirstTap, { once: true, passive: true });

    return () => {
      window.removeEventListener("pointerdown", autoEnableOnFirstTap);
      window.removeEventListener("keydown", autoEnableOnFirstTap);
    };
  }, []);

  const requestBrowserPermission = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const result = await window.Notification.requestPermission();
    setPermissionStatus(result);
  }, []);

  const dispatchVisibleAlert = useCallback((item: LiveNotificationRecord) => {
    const bannerStyle: NotificationBannerStyle =
      item.sound_preset === "celebration" || item.event_type === "negotiation_accepted"
        ? "celebration"
        : "standard";

    // 1. Show visible top-center floating banner inside the app
    setActiveBanner({ ...item, sound_preset: bannerStyle });

    // 2. Trigger native OS notification (Windows / macOS / iPhone / Android plays its own default device sound)
    if (typeof window !== "undefined" && "Notification" in window && window.Notification.permission === "granted") {
      try {
        const osNote = new window.Notification(item.title, {
          body: item.body,
          tag: item.id,
          silent: false, // Explicitly use the user's device default notification sound
        });
        osNote.onclick = () => {
          window.focus();
          if (item.action_url) router.push(item.action_url);
          osNote.close();
        };
      } catch {
        // Fallback for mobile WebViews that restrict direct window.Notification construction
      }
    }
  }, [router]);

  useEffect(() => {
    if (!activeBanner) return;
    const timeout = activeBanner.sound_preset === "celebration" ? 6500 : 5000;
    const timer = setTimeout(() => setActiveBanner(null), timeout);
    return () => clearTimeout(timer);
  }, [activeBanner]);

  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !active) return;
      setUserId(user.id);

      const { data: existing } = await supabase
        .from("app_notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(25);

      if (!active) return;
      if (existing) {
        setNotifications(existing as LiveNotificationRecord[]);
      }

      const uniqueTopic = `app-notifications-${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      channel = supabase
        .channel(uniqueTopic)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "app_notifications",
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            const incoming = payload.new as LiveNotificationRecord;
            setNotifications((prev) => [incoming, ...prev.slice(0, 29)]);
            dispatchVisibleAlert(incoming);
          }
        )
        .subscribe();
    }

    init();

    return () => {
      active = false;
      if (channel) {
        supabase.removeChannel(channel);
        channel = null;
      }
    };
  }, [supabase, dispatchVisibleAlert]);

  const markAsRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    await supabase.from("app_notifications").update({ is_read: true }).eq("id", id);
  }, [supabase]);

  const markAllAsRead = useCallback(async () => {
    if (!userId) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase.from("app_notifications").update({ is_read: true }).eq("user_id", userId).eq("is_read", false);
  }, [supabase, userId]);

  const showLocalAlert = useCallback(
    (params: { title: string; body: string; actionUrl?: string | null; style?: NotificationBannerStyle }) => {
      dispatchVisibleAlert({
        id: `local-${Date.now()}`,
        user_id: userId ?? "guest",
        event_type: params.style === "celebration" ? "negotiation_accepted" : "order_update",
        sound_preset: params.style ?? "standard",
        title: params.title,
        body: params.body,
        action_url: params.actionUrl ?? null,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    },
    [dispatchVisibleAlert, userId]
  );

  const unreadCount = useMemo(() => notifications.filter((n) => !n.is_read).length, [notifications]);
  const isCelebration = activeBanner?.sound_preset === "celebration";

  return (
    <RealtimeNotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        permissionStatus,
        requestBrowserPermission,
        markAsRead,
        markAllAsRead,
        showLocalAlert,
      }}
    >
      {children}

      {activeBanner && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[10000] w-[calc(100vw-1.5rem)] max-w-md animate-in fade-in slide-in-from-top-4 duration-300"
        >
          <div
            onClick={() => {
              markAsRead(activeBanner.id);
              if (activeBanner.action_url) router.push(activeBanner.action_url);
              setActiveBanner(null);
            }}
            className={`cursor-pointer rounded-2xl border p-4 shadow-2xl backdrop-blur-md transition-transform hover:scale-[1.01] ${
              isCelebration
                ? "border-amber-300 bg-gradient-to-r from-emerald-950 via-teal-900 to-emerald-950 text-white ring-2 ring-amber-400/60"
                : "border-slate-200/90 bg-white/95 text-slate-900"
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${
                  isCelebration ? "bg-amber-400 text-emerald-950 shadow-inner" : "bg-slate-900 text-white"
                }`}
              >
                {isCelebration ? "🎉" : "🔔"}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-extrabold">{activeBanner.title}</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveBanner(null);
                    }}
                    className={`rounded-lg px-1.5 py-0.5 text-xs font-bold ${
                      isCelebration ? "text-amber-200 hover:text-white" : "text-slate-400 hover:text-slate-800"
                    }`}
                  >
                    ✕
                  </button>
                </div>
                <p className={`mt-0.5 text-xs leading-relaxed ${isCelebration ? "text-emerald-100" : "text-slate-600"}`}>
                  {activeBanner.body}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </RealtimeNotificationContext.Provider>
  );
}

export function useRealtimeNotifications() {
  const ctx = useContext(RealtimeNotificationContext);
  if (!ctx) {
    throw new Error("useRealtimeNotifications must be used inside <RealtimeNotificationProvider>");
  }
  return ctx;
}
