// Thành tựu: tính hoàn toàn từ dữ liệu nên không thể nhận thưởng hai lần.

import type { DataState } from "./types";
import type { GoalProgressInfo, StreakInfo } from "./logic";
import { habitStats, indexLogs } from "./habits";
import { hourIn } from "./utils";
import { FREE_SEEDS } from "./shop";

export type BadgeTone = "green" | "orange" | "teal" | "amber" | "purple" | "blue" | "pink";

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  tone: BadgeTone;
  reward: number;
  target: number;
  unit: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first-step", name: "Bước đầu tiên", description: "Hoàn thành phiên tập trung đầu tiên", icon: "🌱", tone: "green", reward: 10, target: 1, unit: "phiên" },
  { id: "persistent", name: "Kiên trì", description: "Duy trì chuỗi học 7 ngày", icon: "🔥", tone: "orange", reward: 30, target: 7, unit: "ngày" },
  { id: "disciplined", name: "Kỷ luật", description: "Duy trì chuỗi học 30 ngày", icon: "🏅", tone: "amber", reward: 100, target: 30, unit: "ngày" },
  { id: "deep-focus", name: "Tập trung sâu", description: "Tích lũy 100 giờ học", icon: "🧠", tone: "purple", reward: 200, target: 100, unit: "giờ" },
  { id: "task-master", name: "Bậc thầy nhiệm vụ", description: "Hoàn thành 100 nhiệm vụ", icon: "✅", tone: "blue", reward: 100, target: 100, unit: "nhiệm vụ" },
  { id: "gardener", name: "Nhà làm vườn", description: "Trồng 50 cây", icon: "🌳", tone: "green", reward: 80, target: 50, unit: "cây" },
  { id: "little-forest", name: "Khu rừng nhỏ", description: "Trồng 100 cây", icon: "🌲", tone: "teal", reward: 150, target: 100, unit: "cây" },
  { id: "goal-conqueror", name: "Chinh phục mục tiêu", description: "Hoàn thành một mục tiêu tháng", icon: "🎯", tone: "orange", reward: 50, target: 1, unit: "mục tiêu" },
  { id: "marathon", name: "Học xuyên ngày", description: "Tập trung 2 giờ trong một ngày", icon: "⏱️", tone: "teal", reward: 30, target: 120, unit: "phút" },
  { id: "early-bird", name: "Chim sớm", description: "Bắt đầu một phiên tập trung trước 7 giờ sáng", icon: "🌅", tone: "amber", reward: 20, target: 1, unit: "phiên" },
  { id: "night-owl", name: "Cú đêm", description: "Bắt đầu một phiên tập trung sau 22 giờ", icon: "🦉", tone: "purple", reward: 20, target: 1, unit: "phiên" },
  { id: "habit-21", name: "Thói quen bền bỉ", description: "Giữ chuỗi 21 ngày cho một thói quen", icon: "🔁", tone: "pink", reward: 60, target: 21, unit: "ngày" },
  { id: "note-taker", name: "Người ghi chép", description: "Viết 20 ghi chú", icon: "📝", tone: "blue", reward: 30, target: 20, unit: "ghi chú" },
  { id: "collector", name: "Nhà sưu tầm", description: "Sở hữu 8 loại hạt giống", icon: "🌼", tone: "pink", reward: 40, target: 8, unit: "loại" },
  { id: "decorator", name: "Nhà trang trí", description: "Đặt 5 vật trang trí trong khu vườn", icon: "🏡", tone: "amber", reward: 30, target: 5, unit: "vật phẩm" },
];

export const TONE_COLOR: Record<BadgeTone, string> = {
  green: "#2F9E5B",
  orange: "#FF7036",
  teal: "#1F9C96",
  amber: "#E0A100",
  purple: "#9B59D0",
  blue: "#2B6CD8",
  pink: "#D6409F",
};

export interface AchievementState extends AchievementDef {
  progress: number; // giá trị hiện tại
  unlocked: boolean;
}

export function computeAchievements(
  data: DataState,
  ctx: { streak: StreakInfo; focusByDay: Map<string, number>; progress: Map<string, GoalProgressInfo>; tz: string; today: string },
): AchievementState[] {
  const completedSessions = data.focusSessions.filter((s) => s.completed).length;
  const hours = data.focusSessions.reduce((a, s) => a + s.focusSeconds, 0) / 3600;
  const tasksDone = data.tasks.filter((t) => t.status === "done").length;
  const trees = data.focusSessions.filter((s) => s.plantedSpecies).length;
  const monthGoals = data.goals.filter((g) => g.level === "month" && ctx.progress.get(g.id)?.complete).length;
  const bestDayMin = Math.max(0, ...[...ctx.focusByDay.values()].map((v) => v / 60));
  const early = data.focusSessions.filter((s) => hourIn(s.startedAt, ctx.tz) < 7 && hourIn(s.startedAt, ctx.tz) >= 4).length;
  const late = data.focusSessions.filter((s) => hourIn(s.startedAt, ctx.tz) >= 22).length;
  const idx = indexLogs(data.habitLogs);
  const habitBest = Math.max(0, ...data.habits.filter((h) => h.frequency !== "weekly").map((h) => habitStats(h, idx, data.habitLogs, ctx.today, data.profile.weekStartsOn).longest));
  const owned = new Set([...FREE_SEEDS, ...data.purchases.filter((p) => p.itemId.startsWith("seed:")).map((p) => p.itemId.slice(5))]);
  const placedDecor = data.purchases.filter((p) => p.itemId.startsWith("decor:") && data.gardenSpots.some((g) => g.id === p.id)).length;

  const value: Record<string, number> = {
    "first-step": completedSessions,
    persistent: ctx.streak.longest,
    disciplined: ctx.streak.longest,
    "deep-focus": Math.floor(hours * 10) / 10,
    "task-master": tasksDone,
    gardener: trees,
    "little-forest": trees,
    "goal-conqueror": monthGoals,
    marathon: Math.round(bestDayMin),
    "early-bird": early,
    "night-owl": late,
    "habit-21": habitBest,
    "note-taker": data.notes.length,
    collector: owned.size,
    decorator: placedDecor,
  };
  return ACHIEVEMENTS.map((a) => {
    const progress = value[a.id] ?? 0;
    return { ...a, progress: Math.min(progress, a.target), unlocked: progress >= a.target };
  });
}

/** Tổng thưởng tối đa (dùng cho giới hạn chống gian lận phía máy chủ) */
export const MAX_ACHIEVEMENT_REWARD = ACHIEVEMENTS.reduce((a, x) => a + x.reward, 0);
