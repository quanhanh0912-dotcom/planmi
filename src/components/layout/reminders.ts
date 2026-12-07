"use client";

import { useEffect, useMemo } from "react";
import { expandEvents } from "@/lib/logic";
import { useStore } from "@/store/store";
import { useToast } from "@/components/ui/toast";
import { playChime } from "@/lib/audio";
import { doneOn, indexLogs, isScheduled, weekStartKey } from "@/lib/habits";
import { addDaysKey } from "@/lib/utils";

const FIRED_KEY = "planmi:reminders:fired";

function readFired(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(FIRED_KEY) || "{}");
  } catch {
    return {};
  }
}

export interface UpcomingItem {
  id: string;
  kind: "event" | "task";
  title: string;
  at: Date;
  color: string;
  overdue?: boolean;
}

/** Danh sách sắp diễn ra trong 24h tới (dùng cho chuông thông báo) */
export function useUpcoming(): UpcomingItem[] {
  const { data, today } = useStore();
  return useMemo(() => {
    const now = new Date();
    const until = new Date(now.getTime() + 24 * 3600 * 1000);
    const items: UpcomingItem[] = expandEvents(data.events, now, until)
      .filter((o) => o.start >= new Date(now.getTime() - 15 * 60000))
      .map((o) => ({ id: `${o.event.id}:${o.index}`, kind: "event", title: o.event.title, at: o.start, color: o.event.color }));
    for (const t of data.tasks) {
      if (t.status === "done") continue;
      if (t.scheduledStart) {
        const s = new Date(t.scheduledStart);
        if (s >= now && s <= until) items.push({ id: t.id, kind: "task", title: t.title, at: s, color: t.color });
      }
      if (t.dueDate && t.dueDate <= today) {
        items.push({ id: `${t.id}:due`, kind: "task", title: t.title, at: new Date(t.dueDate + "T23:59"), color: t.color, overdue: t.dueDate < today });
      }
    }
    return items.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 30);
  }, [data.events, data.tasks, today]);
}

/** Bộ hẹn giờ nhắc nhở: hiện thông báo khi đến giờ sự kiện / khung giờ nhiệm vụ */
export function useReminderScheduler() {
  const { data, ready, today, tz } = useStore();
  const toast = useToast();

  useEffect(() => {
    if (!ready) return;
    const check = () => {
      const now = Date.now();
      const fired = readFired();
      let changed = false;
      const fire = (key: string, title: string, body: string) => {
        if (fired[key]) return;
        fired[key] = now;
        changed = true;
        toast({ kind: "info", title, description: body });
        if (data.profile.soundEnabled) playChime();
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          try {
            new Notification(title, { body, icon: "/icon.png" });
          } catch {
            /* ignore */
          }
        }
      };
      const occ = expandEvents(
        data.events.filter((e) => e.reminderMinutes != null),
        new Date(now - 2 * 3600 * 1000),
        new Date(now + 2 * 24 * 3600 * 1000),
      );
      for (const o of occ) {
        const remindAt = o.start.getTime() - (o.event.reminderMinutes ?? 0) * 60000;
        // chỉ nhắc nếu thời điểm nhắc vừa qua (trong 10 phút) và sự kiện chưa bắt đầu quá lâu
        if (now >= remindAt && now - remindAt < 10 * 60000) {
          const mins = Math.round((o.start.getTime() - now) / 60000);
          fire(
            `e:${o.event.id}:${o.start.getTime()}`,
            `🔔 ${o.event.title}`,
            mins > 0 ? `Bắt đầu sau ${mins >= 60 ? Math.round(mins / 60) + " giờ" : mins + " phút"}` : "Đang bắt đầu",
          );
        }
      }
      for (const t of data.tasks) {
        if (t.status === "done" || !t.scheduledStart) continue;
        const s = new Date(t.scheduledStart).getTime();
        if (now >= s && now - s < 10 * 60000) fire(`t:${t.id}:${s}`, `⏰ Đến giờ: ${t.title}`, "Bắt đầu phiên tập trung cho nhiệm vụ này nhé!");
      }
      // Nhắc thói quen chưa hoàn thành khi đến giờ đã đặt
      const hm = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(now));
      const toMin = (x: string) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5));
      const idx = indexLogs(data.habitLogs);
      for (const h of data.habits) {
        if (h.archived || !h.reminderTime || !isScheduled(h, today) || doneOn(idx, h, today)) continue;
        if (h.frequency === "weekly") {
          const ws = weekStartKey(today, data.profile.weekStartsOn);
          let n = 0;
          for (let i = 0; i < 7; i++) if (doneOn(idx, h, addDaysKey(ws, i))) n++;
          if (n >= h.timesPerWeek) continue;
        }
        const diff = toMin(hm) - toMin(h.reminderTime);
        if (diff >= 0 && diff < 10) fire(`h:${h.id}:${today}`, `${h.icon} ${h.title}`, "Đến giờ duy trì thói quen rồi, check-in ngay nhé!");
      }
      if (changed) {
        // dọn các mục cũ hơn 3 ngày
        for (const [k, v] of Object.entries(fired)) if (now - v > 3 * 86400000) delete fired[k];
        localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
      }
    };
    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [data.events, data.tasks, data.habits, data.habitLogs, data.profile.soundEnabled, data.profile.weekStartsOn, today, tz, ready, toast]);
}
