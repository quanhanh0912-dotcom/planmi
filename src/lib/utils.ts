import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  format,
  parseISO,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
  isWeekend,
} from "date-fns";
import { vi } from "date-fns/locale";
import type { GoalLevel, Recurrence } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export const nowISO = () => new Date().toISOString();

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Ho_Chi_Minh";
  } catch {
    return "Asia/Ho_Chi_Minh";
  }
}

/** Ngày (yyyy-MM-dd) của một thời điểm theo múi giờ cho trước */
export function dateKey(d: Date | string | number = new Date(), tz?: string): string {
  const date = typeof d === "string" || typeof d === "number" ? new Date(d) : d;
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz || browserTimezone(),
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return format(date, "yyyy-MM-dd");
  }
}

/** Giờ trong ngày (0-23) theo múi giờ */
export function hourIn(d: Date | string, tz?: string): number {
  const date = typeof d === "string" ? new Date(d) : d;
  try {
    const h = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz || browserTimezone(),
      hour: "2-digit",
      hourCycle: "h23",
    }).format(date);
    return parseInt(h, 10);
  } catch {
    return date.getHours();
  }
}

/** Parse "yyyy-MM-dd" thành Date (00:00 giờ địa phương) */
export function parseDay(key: string): Date {
  return parseISO(key);
}

export function toDayKey(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

export function addDaysKey(key: string, n: number): string {
  return toDayKey(addDays(parseDay(key), n));
}

export function fmt(d: Date | string, pattern: string): string {
  const date = typeof d === "string" ? (d.length === 10 ? parseDay(d) : parseISO(d)) : d;
  return format(date, pattern, { locale: vi });
}

export function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatMinutes(totalMinutes: number): string {
  const m = Math.round(totalMinutes);
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} giờ ${r} phút` : `${h} giờ`;
}

export function formatHoursShort(totalMinutes: number): string {
  const h = totalMinutes / 60;
  if (h < 1) return `${Math.round(totalMinutes)}p`;
  return `${h.toFixed(h < 10 ? 1 : 0).replace(".0", "")}h`;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

// ---------- Kỳ kế hoạch ----------

// Planmi không dùng cấp quý (kiểu "quarter" vẫn giữ để tương thích dữ liệu cũ)
export const LEVELS: GoalLevel[] = ["year", "month", "week", "day"];

export const LEVEL_LABEL: Record<GoalLevel, string> = {
  year: "Năm",
  quarter: "Quý",
  month: "Tháng",
  week: "Tuần",
  day: "Ngày",
};

export function periodStartOf(level: GoalLevel, d: Date, weekStartsOn: 0 | 1 = 1): string {
  switch (level) {
    case "year":
      return toDayKey(startOfYear(d));
    case "quarter":
      return toDayKey(startOfQuarter(d));
    case "month":
      return toDayKey(startOfMonth(d));
    case "week":
      return toDayKey(startOfWeek(d, { weekStartsOn }));
    case "day":
      return toDayKey(d);
  }
}

export function periodShift(level: GoalLevel, start: string, n: number): string {
  const d = parseDay(start);
  switch (level) {
    case "year":
      return toDayKey(addYears(d, n));
    case "quarter":
      return toDayKey(addMonths(d, 3 * n));
    case "month":
      return toDayKey(addMonths(d, n));
    case "week":
      return toDayKey(addWeeks(d, n));
    case "day":
      return toDayKey(addDays(d, n));
  }
}

/** Ngày cuối cùng (bao gồm) của kỳ */
export function periodEnd(level: GoalLevel, start: string): string {
  return addDaysKey(periodShift(level, start, 1), -1);
}

export function periodLabel(level: GoalLevel, start: string): string {
  const d = parseDay(start);
  switch (level) {
    case "year":
      return `Năm ${format(d, "yyyy")}`;
    case "quarter":
      return `Quý ${Math.floor(d.getMonth() / 3) + 1}/${format(d, "yyyy")}`;
    case "month":
      return capitalize(format(d, "LLLL yyyy", { locale: vi }));
    case "week":
      return `Tuần ${format(d, "dd/MM")} – ${format(parseDay(periodEnd("week", start)), "dd/MM/yyyy")}`;
    case "day":
      return capitalize(format(d, "EEEE, dd/MM/yyyy", { locale: vi }));
  }
}

export function parentLevel(level: GoalLevel): GoalLevel | null {
  const i = LEVELS.indexOf(level);
  return i > 0 ? LEVELS[i - 1] : null;
}

export function childLevel(level: GoalLevel): GoalLevel | null {
  const i = LEVELS.indexOf(level);
  return i < LEVELS.length - 1 ? LEVELS[i + 1] : null;
}

// ---------- Lặp lại ----------

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  none: "Không lặp",
  daily: "Hằng ngày",
  weekdays: "Các ngày trong tuần (T2–T6)",
  weekly: "Hằng tuần",
  monthly: "Hằng tháng",
  yearly: "Hằng năm",
};

/** Lần lặp kế tiếp của một ngày */
export function nextOccurrence(d: Date, r: Recurrence): Date {
  switch (r) {
    case "daily":
      return addDays(d, 1);
    case "weekdays": {
      let n = addDays(d, 1);
      while (isWeekend(n)) n = addDays(n, 1);
      return n;
    }
    case "weekly":
      return addWeeks(d, 1);
    case "monthly":
      return addMonths(d, 1);
    case "yearly":
      return addYears(d, 1);
    default:
      return d;
  }
}

export function greeting(hour: number): string {
  if (hour < 11) return "Chào buổi sáng";
  if (hour < 13) return "Chào buổi trưa";
  if (hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export const COLOR_OPTIONS = [
  "#2F9E5B", // green
  "#FF7036", // orange
  "#2A9D97", // ice teal
  "#0F3B27", // move green
  "#7BC74D", // lime (đậm hơn để dễ đọc)
  "#8C7AB8", // lavender
  "#D07AA0", // rose
  "#D99A2B", // amber
];

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}
