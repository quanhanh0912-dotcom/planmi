// Tính toán cho trang Thống kê. Mọi số liệu đều suy ra từ dữ liệu gốc.

import type { DataState, GoalLevel } from "./types";
import type { GoalProgressInfo } from "./logic";
import { addDaysKey, dateKey, hourIn, parseDay, periodEnd, toDayKey } from "./utils";

export interface Range {
  from: string; // yyyy-MM-dd (bao gồm)
  to: string; // yyyy-MM-dd (bao gồm)
}

export function daysBetween(from: string, to: string) {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86400000) + 1;
}

export function eachDay(r: Range): string[] {
  const out: string[] = [];
  for (let d = r.from; d <= r.to; d = addDaysKey(d, 1)) out.push(d);
  return out;
}

export function previousRange(r: Range): Range {
  const n = daysBetween(r.from, r.to);
  return { from: addDaysKey(r.from, -n), to: addDaysKey(r.from, -1) };
}

export interface PeriodStats {
  focusSeconds: number;
  /** Số ngày đã trôi qua trong kỳ (không tính ngày tương lai) */
  elapsedDays: number;
  activeDays: number;
  avgPerDayMin: number;
  sessions: number;
  pomodoros: number;
  trees: number;
  coins: number;
  tasksTotal: number;
  tasksDone: number;
  tasksOverdue: number;
  completionRate: number;
  goalsTotal: number;
  goalsDone: number;
  goalProgress: number;
  byDay: Map<string, number>; // giây
  bySubject: { name: string; seconds: number }[];
  byTask: { id: string; name: string; seconds: number }[];
  byHour: number[]; // phút theo giờ bắt đầu
}

export function periodStats(data: DataState, r: Range, today: string, tz: string, progress: Map<string, GoalProgressInfo>): PeriodStats {
  const sessions = data.focusSessions.filter((s) => s.localDate >= r.from && s.localDate <= r.to);
  const byDay = new Map<string, number>();
  const subj = new Map<string, number>();
  const task = new Map<string, number>();
  const byHour = Array.from({ length: 24 }, () => 0);
  let focusSeconds = 0;
  for (const s of sessions) {
    focusSeconds += s.focusSeconds;
    byDay.set(s.localDate, (byDay.get(s.localDate) ?? 0) + s.focusSeconds);
    const name = s.subject?.trim() || "Chưa phân loại";
    subj.set(name, (subj.get(name) ?? 0) + s.focusSeconds);
    if (s.taskId) task.set(s.taskId, (task.get(s.taskId) ?? 0) + s.focusSeconds);
    // phân bổ thời gian vào từng khung giờ theo thời điểm bắt đầu và độ dài phiên
    let remaining = s.focusSeconds;
    let h = hourIn(s.startedAt, tz);
    const startMin = new Date(s.startedAt).getMinutes();
    let firstChunk = Math.min(remaining, (60 - startMin) * 60);
    while (remaining > 0) {
      byHour[h] += firstChunk / 60;
      remaining -= firstChunk;
      h = (h + 1) % 24;
      firstChunk = Math.min(remaining, 3600);
    }
  }
  const lastCounted = r.to < today ? r.to : today;
  const elapsedDays = lastCounted >= r.from ? daysBetween(r.from, lastCounted) : 0;

  const inRange = (d: string | null) => !!d && d >= r.from && d <= r.to;
  const tasks = data.tasks.filter((t) => (t.dueDate ? inRange(t.dueDate) : inRange(dateKey(t.createdAt, tz))));
  const tasksDone = tasks.filter((t) => t.status === "done").length;
  const tasksOverdue = tasks.filter((t) => t.status !== "done" && t.dueDate && t.dueDate < today).length;

  const goals = data.goals.filter((g) => g.level !== "quarter" && g.periodStart <= r.to && periodEnd(g.level as GoalLevel, g.periodStart) >= r.from);
  const goalsDone = goals.filter((g) => progress.get(g.id)?.complete).length;
  const goalProgress = goals.length ? goals.reduce((a, g) => a + (progress.get(g.id)?.progress ?? 0), 0) / goals.length : 0;

  const taskName = new Map(data.tasks.map((t) => [t.id, t.title]));
  return {
    focusSeconds,
    elapsedDays,
    activeDays: [...byDay.values()].filter((v) => v > 0).length,
    avgPerDayMin: elapsedDays ? focusSeconds / 60 / elapsedDays : 0,
    sessions: sessions.length,
    pomodoros: sessions.filter((s) => s.mode === "pomodoro" && s.completed).length,
    trees: sessions.filter((s) => s.plantedSpecies).length,
    coins: sessions.reduce((a, s) => a + (s.coinsEarned || 0), 0),
    tasksTotal: tasks.length,
    tasksDone,
    tasksOverdue,
    completionRate: tasks.length ? tasksDone / tasks.length : 0,
    goalsTotal: goals.length,
    goalsDone,
    goalProgress,
    byDay,
    bySubject: [...subj.entries()].map(([name, seconds]) => ({ name, seconds })).sort((a, b) => b.seconds - a.seconds),
    byTask: [...task.entries()]
      .map(([id, seconds]) => ({ id, name: taskName.get(id) ?? "Nhiệm vụ đã xóa", seconds }))
      .sort((a, b) => b.seconds - a.seconds),
    byHour,
  };
}

/** Gom thời gian tập trung theo ngày / tuần / tháng tùy độ dài kỳ */
export function bucketize(byDay: Map<string, number>, r: Range, weekStartsOn: 0 | 1) {
  const n = daysBetween(r.from, r.to);
  const unit: "day" | "week" | "month" = n <= 62 ? "day" : n <= 200 ? "week" : "month";
  const buckets = new Map<string, number>();
  const keyOf = (d: string) => {
    if (unit === "day") return d;
    if (unit === "month") return d.slice(0, 7) + "-01";
    const dt = parseDay(d);
    const diff = (dt.getDay() - weekStartsOn + 7) % 7;
    return toDayKey(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - diff));
  };
  for (const d of eachDay(r)) buckets.set(keyOf(d), (buckets.get(keyOf(d)) ?? 0) + (byDay.get(d) ?? 0));
  return { unit, rows: [...buckets.entries()].map(([key, sec]) => ({ key, minutes: Math.round(sec / 60) })) };
}

/** Phần trăm thay đổi so với kỳ trước (null nếu kỳ trước bằng 0) */
export function delta(cur: number, prev: number): number | null {
  if (!prev) return cur ? null : 0;
  return (cur - prev) / prev;
}
