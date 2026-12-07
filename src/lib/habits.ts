// Logic thói quen: lịch thực hiện, streak riêng, tỷ lệ duy trì.
// Mọi chỉ số được tính từ nhật ký (habitLogs) nên luôn nhất quán.

import type { Habit, HabitLog } from "./types";
import { addDaysKey, parseDay } from "./utils";

export const WEEKDAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export const logId = (habitId: string, date: string) => `${habitId}:${date}`;

export function weekdayOf(date: string) {
  return parseDay(date).getDay();
}

/** Ngày đầu tuần chứa `date` */
export function weekStartKey(date: string, weekStartsOn: 0 | 1) {
  const wd = weekdayOf(date);
  const diff = (wd - weekStartsOn + 7) % 7;
  return addDaysKey(date, -diff);
}

/** Thói quen có được lên lịch vào ngày này không (weekly: mọi ngày đều có thể làm) */
export function isScheduled(h: Habit, date: string) {
  if (date < h.startDate) return false;
  if (h.frequency === "days") return h.daysOfWeek.includes(weekdayOf(date));
  return true;
}

export function frequencyLabel(h: Habit) {
  if (h.frequency === "daily") return "Mỗi ngày";
  if (h.frequency === "weekly") return `${h.timesPerWeek} lần / tuần`;
  const days = [...h.daysOfWeek].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (days.length === 7) return "Mỗi ngày";
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return "Thứ 2 – Thứ 6";
  return days.map((d) => WEEKDAY_SHORT[d]).join(", ");
}

export function targetLabel(h: Habit) {
  return h.target > 1 || h.unit ? `${h.target} ${h.unit}`.trim() : "";
}

export type LogIndex = Map<string, HabitLog>;

export function indexLogs(logs: HabitLog[]): LogIndex {
  return new Map(logs.map((l) => [l.id, l]));
}

export function valueOn(idx: LogIndex, h: Habit, date: string) {
  return idx.get(logId(h.id, date))?.value ?? 0;
}

export function doneOn(idx: LogIndex, h: Habit, date: string) {
  return valueOn(idx, h, date) >= h.target;
}

function weekCount(idx: LogIndex, h: Habit, weekStart: string) {
  let n = 0;
  for (let i = 0; i < 7; i++) if (doneOn(idx, h, addDaysKey(weekStart, i))) n++;
  return n;
}

export interface HabitStats {
  /** Chuỗi hiện tại: số ngày (hoặc số tuần với thói quen theo tuần) */
  current: number;
  longest: number;
  unit: "ngày" | "tuần";
  /** Tỷ lệ duy trì trong 30 ngày gần nhất (0..1) */
  rate30: number;
  /** Tỷ lệ duy trì kể từ ngày bắt đầu */
  rateAll: number;
  totalDone: number;
  /** Tổng giá trị định lượng đã ghi nhận */
  totalValue: number;
  doneToday: boolean;
  /** Với thói quen theo tuần: số lần đã làm trong tuần này */
  thisWeek: number;
}

export function habitStats(h: Habit, idx: LogIndex, logs: HabitLog[], today: string, weekStartsOn: 0 | 1): HabitStats {
  const mine = logs.filter((l) => l.habitId === h.id);
  const totalDone = mine.filter((l) => l.value >= h.target).length;
  const totalValue = mine.reduce((a, l) => a + l.value, 0);
  const doneToday = doneOn(idx, h, today);
  const start = h.startDate <= today ? h.startDate : today;

  if (h.frequency === "weekly") {
    const curWeek = weekStartKey(today, weekStartsOn);
    const firstWeek = weekStartKey(start, weekStartsOn);
    const thisWeek = weekCount(idx, h, curWeek);
    const met = (ws: string) => weekCount(idx, h, ws) >= h.timesPerWeek;
    // chuỗi hiện tại: tuần này tính nếu đã đạt, nếu chưa thì bắt đầu từ tuần trước
    let current = 0;
    let ws = met(curWeek) ? curWeek : addDaysKey(curWeek, -7);
    while (ws >= firstWeek && met(ws)) {
      current++;
      ws = addDaysKey(ws, -7);
    }
    let longest = 0;
    let run = 0;
    let weeks = 0;
    let metWeeks = 0;
    for (let w = firstWeek; w <= curWeek; w = addDaysKey(w, 7)) {
      const ok = met(w);
      if (w < curWeek || ok) {
        weeks++;
        if (ok) metWeeks++;
      }
      run = ok ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    // 30 ngày ≈ 4 tuần gần nhất (không tính tuần hiện tại nếu chưa đạt)
    let w4 = 0;
    let w4met = 0;
    for (let i = 0; i < 5 && w4 < 4; i++) {
      const w = addDaysKey(curWeek, -7 * i);
      if (w < firstWeek) break;
      if (i === 0 && !met(w)) continue;
      w4++;
      if (met(w)) w4met++;
    }
    return {
      current,
      longest,
      unit: "tuần",
      rate30: w4 ? w4met / w4 : 0,
      rateAll: weeks ? metWeeks / weeks : 0,
      totalDone,
      totalValue,
      doneToday,
      thisWeek,
    };
  }

  // daily / days: chỉ xét các ngày được lên lịch
  let current = 0;
  let d = doneToday || !isScheduled(h, today) ? today : addDaysKey(today, -1);
  let guard = 0;
  while (d >= start && guard++ < 3660) {
    if (isScheduled(h, d)) {
      if (!doneOn(idx, h, d)) break;
      current++;
    }
    d = addDaysKey(d, -1);
  }
  let longest = 0;
  let run = 0;
  let sched = 0;
  let schedDone = 0;
  let sched30 = 0;
  let done30 = 0;
  const from30 = addDaysKey(today, -29);
  for (let x = start; x <= today; x = addDaysKey(x, 1)) {
    if (!isScheduled(h, x)) continue;
    const ok = doneOn(idx, h, x);
    // hôm nay chưa làm thì chưa tính là bỏ lỡ
    if (x === today && !ok) continue;
    sched++;
    if (ok) schedDone++;
    if (x >= from30) {
      sched30++;
      if (ok) done30++;
    }
    run = ok ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return {
    current,
    longest,
    unit: "ngày",
    rate30: sched30 ? done30 / sched30 : 0,
    rateAll: sched ? schedDone / sched : 0,
    totalDone,
    totalValue,
    doneToday,
    thisWeek: weekCount(idx, h, weekStartKey(today, weekStartsOn)),
  };
}

/** Các ngày trong tuần chứa `date`, theo thứ tự hiển thị */
export function weekDays(date: string, weekStartsOn: 0 | 1) {
  const ws = weekStartKey(date, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDaysKey(ws, i));
}

/** Lưới heatmap: các cột tuần, mỗi cột 7 ngày, kết thúc ở tuần chứa `end` */
export function heatmapWeeks(end: string, weeks: number, weekStartsOn: 0 | 1): string[][] {
  const lastWs = weekStartKey(end, weekStartsOn);
  const cols: string[][] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = addDaysKey(lastWs, -7 * i);
    cols.push(Array.from({ length: 7 }, (_, j) => addDaysKey(ws, j)));
  }
  return cols;
}

export const HABIT_ICONS = ["🌱", "📚", "📖", "✍️", "🧠", "🗣️", "🎧", "💻", "🏃", "🧘", "💪", "🚴", "💧", "🥗", "🍎", "😴", "🌅", "🧹", "💰", "🎸", "🎨", "🙏", "📵", "☀️"];

export const HABIT_TEMPLATES: { title: string; icon: string; target: number; unit: string; color: string }[] = [
  { title: "Đọc sách", icon: "📖", target: 10, unit: "trang", color: "#2F9E5B" },
  { title: "Học từ vựng", icon: "🗣️", target: 30, unit: "từ", color: "#1F9C96" },
  { title: "Uống nước", icon: "💧", target: 8, unit: "cốc", color: "#2B8CD8" },
  { title: "Tập thể dục", icon: "🏃", target: 30, unit: "phút", color: "#FF7036" },
  { title: "Thiền", icon: "🧘", target: 10, unit: "phút", color: "#9B59D0" },
  { title: "Viết nhật ký", icon: "✍️", target: 1, unit: "", color: "#E0A100" },
];
