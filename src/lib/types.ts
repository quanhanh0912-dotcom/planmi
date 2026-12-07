// Kiểu dữ liệu dùng chung cho toàn bộ Planmi.
// Ngày dạng "yyyy-MM-dd" (theo múi giờ người dùng), thời điểm dạng ISO string.

export type ID = string;

export type GoalLevel = "year" | "quarter" | "month" | "week" | "day";

export interface Goal {
  id: ID;
  title: string;
  description: string;
  level: GoalLevel;
  /** Ngày bắt đầu của kỳ (đầu năm/quý/tháng/tuần/ngày) */
  periodStart: string;
  parentId: ID | null;
  dueDate: string | null;
  color: string;
  /** Hoàn thành thủ công (dùng khi mục tiêu không có nhiệm vụ / mục tiêu con) */
  done: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TaskStatus = "todo" | "in_progress" | "done";
export type Priority = "high" | "medium" | "low";
export type Recurrence = "none" | "daily" | "weekdays" | "weekly" | "monthly" | "yearly";

export interface Subtask {
  id: ID;
  title: string;
  done: boolean;
}

export interface Attachment {
  id: ID;
  name: string;
  url: string;
}

export interface Task {
  id: ID;
  title: string;
  notes: string;
  status: TaskStatus;
  priority: Priority;
  startDate: string | null;
  dueDate: string | null;
  labels: string[];
  color: string;
  subtasks: Subtask[];
  attachments: Attachment[];
  goalId: ID | null;
  recurrence: Recurrence;
  estimateMinutes: number | null;
  /** Thời gian thực tế nhập tay (cộng thêm thời gian từ phiên tập trung) */
  manualMinutes: number;
  /** Time blocking trên lịch */
  scheduledStart: string | null;
  scheduledEnd: string | null;
  sortOrder: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type EventType = "event" | "class" | "exam" | "deadline" | "other";

export interface CalendarEvent {
  id: ID;
  title: string;
  type: EventType;
  start: string; // ISO
  end: string; // ISO
  allDay: boolean;
  color: string;
  notes: string;
  recurrence: Recurrence;
  recurrenceUntil: string | null;
  /** Nhắc trước bao nhiêu phút; null = không nhắc */
  reminderMinutes: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface DayNote {
  id: ID; // = date
  date: string;
  text: string;
  updatedAt: string;
}

export interface PlanReview {
  id: ID; // `${level}:${periodStart}`
  level: GoalLevel;
  periodStart: string;
  text: string;
  updatedAt: string;
}

export type TimerMode = "pomodoro" | "countdown" | "stopwatch";

export interface FocusSession {
  id: ID;
  mode: TimerMode;
  startedAt: string;
  endedAt: string;
  /** Số giây tập trung thực tế (không gồm thời gian tạm dừng / nghỉ) */
  focusSeconds: number;
  plannedSeconds: number | null;
  completed: boolean;
  taskId: ID | null;
  subject: string;
  seed: string;
  /** Cây được trồng (null nếu phiên không đủ điều kiện) */
  plantedSpecies: string | null;
  coinsEarned: number;
  /** Ngày ghi nhận theo múi giờ người dùng */
  localDate: string;
  createdAt: string;
}

export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  autoStartNext: boolean;
}

export interface Profile {
  displayName: string;
  dailyGoalMinutes: number;
  timezone: string;
  theme: "light" | "dark" | "system";
  pomodoro: PomodoroSettings;
  countdownMinutes: number;
  soundEnabled: boolean;
  ambientVolume: number;
  quickNote: string;
  subjects: string[];
  weekStartsOn: 0 | 1;
  updatedAt: string;
}

export interface DataState {
  goals: Goal[];
  tasks: Task[];
  events: CalendarEvent[];
  dayNotes: DayNote[];
  reviews: PlanReview[];
  focusSessions: FocusSession[];
  profile: Profile;
}

export type CollectionName = Exclude<keyof DataState, "profile">;

export type Entity<K extends CollectionName> = DataState[K][number];
