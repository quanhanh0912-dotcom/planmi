// Logic nghiệp vụ dùng chung: tiến độ mục tiêu, streak, xu, thống kê.
// Mọi chỉ số được TÍNH từ dữ liệu gốc (phiên tập trung, nhiệm vụ, mục tiêu)
// nên không thể bị cộng trùng khi một thao tác được lặp lại.

import type { CalendarEvent, DataState, FocusSession, Goal, GoalLevel, Task } from "./types";
import { addDaysKey, dateKey, nextOccurrence, parseDay, toDayKey } from "./utils";

/** Một ngày được tính vào streak khi tập trung đủ 10 phút */
export const STREAK_MIN_SECONDS = 10 * 60;
/** Phiên nhận xu khi hoàn thành và dài tối thiểu 10 phút (1 xu / 10 phút) */
export const MIN_REWARD_SECONDS = 10 * 60;
/** Phiên được trồng cây khi hoàn thành và dài tối thiểu 5 phút */
export const MIN_PLANT_SECONDS = 5 * 60;

/** Cỡ cây theo thời lượng phiên: 5–25′ mầm · 30–55′ cây con · 60–85′ cây lớn · 90–120′ cây to */
export type TreeTier = 0 | 1 | 2 | 3;
export const TREE_TIERS: { label: string; range: string; stage: 1 | 2 | 3; scale: number }[] = [
  { label: "Mầm cây", range: "5–25 phút", stage: 1, scale: 0.72 },
  { label: "Cây con", range: "30–55 phút", stage: 2, scale: 0.88 },
  { label: "Cây lớn", range: "60–85 phút", stage: 3, scale: 1 },
  { label: "Cây to", range: "90–120 phút", stage: 3, scale: 1.32 },
];
export function treeTier(focusSeconds: number): TreeTier {
  const m = Math.round(focusSeconds / 60);
  if (m >= 90) return 3;
  if (m >= 60) return 2;
  if (m >= 30) return 1;
  return 0;
}
/** Giới hạn tối đa một phiên bấm giờ để hạn chế gian lận */
export const MAX_SESSION_SECONDS = 4 * 60 * 60;

export function coinsForSession(focusSeconds: number, completed: boolean): number {
  if (!completed || focusSeconds < MIN_REWARD_SECONDS) return 0;
  return Math.floor(Math.min(focusSeconds, MAX_SESSION_SECONDS) / 600); // 1 xu / 10 phút
}

export const GOAL_REWARD: Partial<Record<GoalLevel, number>> = { day: 5, week: 20, month: 50 };
export const STREAK_7_REWARD = 15;

// ---------- Mục tiêu ----------

export function taskProgress(t: Task): number {
  if (t.status === "done") return 1;
  if (t.subtasks.length) {
    const done = t.subtasks.filter((s) => s.done).length;
    return (done / t.subtasks.length) * 0.9; // chưa đánh dấu hoàn thành thì tối đa 90%
  }
  return t.status === "in_progress" ? 0.25 : 0;
}

export interface GoalProgressInfo {
  progress: number; // 0..1
  complete: boolean;
  childCount: number;
  taskCount: number;
  tasksDone: number;
}

export function computeGoalProgress(goals: Goal[], tasks: Task[]): Map<string, GoalProgressInfo> {
  const childrenOf = new Map<string, Goal[]>();
  for (const g of goals) {
    if (g.parentId) {
      const arr = childrenOf.get(g.parentId) ?? [];
      arr.push(g);
      childrenOf.set(g.parentId, arr);
    }
  }
  const tasksOf = new Map<string, Task[]>();
  for (const t of tasks) {
    if (t.goalId) {
      const arr = tasksOf.get(t.goalId) ?? [];
      arr.push(t);
      tasksOf.set(t.goalId, arr);
    }
  }
  const result = new Map<string, GoalProgressInfo>();
  const visiting = new Set<string>();

  const calc = (g: Goal): GoalProgressInfo => {
    const cached = result.get(g.id);
    if (cached) return cached;
    if (visiting.has(g.id)) return { progress: 0, complete: false, childCount: 0, taskCount: 0, tasksDone: 0 };
    visiting.add(g.id);
    const kids = childrenOf.get(g.id) ?? [];
    const ts = tasksOf.get(g.id) ?? [];
    const parts: number[] = [];
    for (const k of kids) parts.push(calc(k).progress);
    for (const t of ts) parts.push(taskProgress(t));
    let progress = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0;
    if (g.done) progress = 1;
    const info: GoalProgressInfo = {
      progress,
      complete: g.done || (parts.length > 0 && progress >= 0.999),
      childCount: kids.length,
      taskCount: ts.length,
      tasksDone: ts.filter((t) => t.status === "done").length,
    };
    visiting.delete(g.id);
    result.set(g.id, info);
    return info;
  };
  goals.forEach(calc);
  return result;
}

// ---------- Tập trung & streak ----------

export function focusSecondsByDay(sessions: FocusSession[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of sessions) map.set(s.localDate, (map.get(s.localDate) ?? 0) + s.focusSeconds);
  return map;
}

export interface StreakInfo {
  current: number;
  longest: number;
  /** Tổng số mốc 7 ngày đã đạt (để thưởng xu) */
  sevenDayMilestones: number;
  activeToday: boolean;
}

export function computeStreak(byDay: Map<string, number>, today: string): StreakInfo {
  const qualified = [...byDay.entries()]
    .filter(([, sec]) => sec >= STREAK_MIN_SECONDS)
    .map(([d]) => d)
    .sort();
  const set = new Set(qualified);
  let longest = 0;
  let milestones = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of qualified) {
    run = prev && addDaysKey(prev, 1) === d ? run + 1 : 1;
    if (run % 7 === 0) milestones++;
    longest = Math.max(longest, run);
    prev = d;
  }
  const activeToday = set.has(today);
  let cursor = activeToday ? today : addDaysKey(today, -1);
  let current = 0;
  while (set.has(cursor)) {
    current++;
    cursor = addDaysKey(cursor, -1);
  }
  return { current, longest, sevenDayMilestones: milestones, activeToday };
}

// ---------- Xu ----------

export interface CoinBreakdown {
  focus: number;
  goals: number;
  streak: number;
  total: number;
}

export function computeCoins(state: DataState, progress: Map<string, GoalProgressInfo>, streak: StreakInfo): CoinBreakdown {
  const focus = state.focusSessions.reduce((a, s) => a + (s.coinsEarned || 0), 0);
  // Mỗi kỳ chỉ thưởng một lần cho mỗi cấp (chống tạo nhiều mục tiêu để lấy xu).
  const rewardedPeriods = new Set<string>();
  let goals = 0;
  for (const g of state.goals) {
    const reward = GOAL_REWARD[g.level];
    if (!reward) continue;
    const info = progress.get(g.id);
    if (!info?.complete) continue;
    const key = `${g.level}:${g.periodStart}`;
    if (rewardedPeriods.has(key)) continue;
    rewardedPeriods.add(key);
    goals += reward;
  }
  const streakCoins = streak.sevenDayMilestones * STREAK_7_REWARD;
  return { focus, goals, streak: streakCoins, total: focus + goals + streakCoins };
}

// ---------- Nhiệm vụ ----------

export function isOverdue(t: Task, today: string) {
  return t.status !== "done" && !!t.dueDate && t.dueDate < today;
}

export function taskActualMinutes(t: Task, sessions: FocusSession[]) {
  const sec = sessions.filter((s) => s.taskId === t.id).reduce((a, s) => a + s.focusSeconds, 0);
  return Math.round(sec / 60) + (t.manualMinutes || 0);
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;
export function comparePriority(a: Task, b: Task) {
  return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
}

/** Nhiệm vụ hiển thị cho "hôm nay": đến hạn hôm nay, quá hạn, đang làm, hoặc đã xếp lịch hôm nay */
export function tasksForDay(tasks: Task[], day: string, tz: string): Task[] {
  return tasks.filter((t) => {
    if (t.dueDate === day) return true;
    if (t.scheduledStart && dateKey(t.scheduledStart, tz) === day) return true;
    if (t.status !== "done" && t.dueDate && t.dueDate < day) return true;
    if (t.status === "done" && t.completedAt && dateKey(t.completedAt, tz) === day && !t.dueDate) return true;
    if (t.startDate && t.startDate <= day && t.dueDate && t.dueDate >= day && t.status !== "done") return true;
    return false;
  });
}

// ---------- Sự kiện lặp ----------

export interface EventOccurrence {
  event: CalendarEvent;
  start: Date;
  end: Date;
  index: number;
}

export function expandEvents(events: CalendarEvent[], rangeStart: Date, rangeEnd: Date): EventOccurrence[] {
  const out: EventOccurrence[] = [];
  for (const ev of events) {
    const s0 = new Date(ev.start);
    const e0 = new Date(ev.end);
    const dur = Math.max(0, e0.getTime() - s0.getTime());
    if (ev.recurrence === "none") {
      if (e0 >= rangeStart && s0 <= rangeEnd) out.push({ event: ev, start: s0, end: e0, index: 0 });
      continue;
    }
    const until = ev.recurrenceUntil ? new Date(parseDay(ev.recurrenceUntil).getTime() + 86400000 - 1) : null;
    let cur = s0;
    for (let i = 0; i < 5000; i++) {
      if (cur > rangeEnd || (until && cur > until)) break;
      const end = new Date(cur.getTime() + dur);
      if (end >= rangeStart) out.push({ event: ev, start: cur, end, index: i });
      cur = nextOccurrence(cur, ev.recurrence);
    }
  }
  return out;
}

export function lastNDays(today: string, n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(addDaysKey(today, -i));
  return out;
}

export { toDayKey };
