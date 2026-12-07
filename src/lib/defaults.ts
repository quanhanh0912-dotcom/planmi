import type {
  CalendarEvent,
  DataState,
  Goal,
  GoalLevel,
  Profile,
  Task,
} from "./types";
import { browserTimezone, nowISO, uid } from "./utils";

export function defaultProfile(): Profile {
  return {
    displayName: "",
    dailyGoalMinutes: 120,
    timezone: browserTimezone(),
    theme: "system",
    pomodoro: {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      sessionsBeforeLongBreak: 4,
      autoStartNext: true,
    },
    countdownMinutes: 45,
    soundEnabled: true,
    ambientVolume: 0.5,
    quickNote: "",
    subjects: ["Tiếng Anh", "Toán", "Lập trình", "Công việc"],
    weekStartsOn: 1,
    updatedAt: nowISO(),
  };
}

export function emptyState(): DataState {
  return {
    goals: [],
    tasks: [],
    events: [],
    dayNotes: [],
    reviews: [],
    focusSessions: [],
    profile: defaultProfile(),
  };
}

export function newTask(partial: Partial<Task> = {}): Task {
  const t = nowISO();
  return {
    id: uid(),
    title: "",
    notes: "",
    status: "todo",
    priority: "medium",
    startDate: null,
    dueDate: null,
    labels: [],
    color: "#789B85",
    subtasks: [],
    attachments: [],
    goalId: null,
    recurrence: "none",
    estimateMinutes: null,
    manualMinutes: 0,
    scheduledStart: null,
    scheduledEnd: null,
    sortOrder: Date.now(),
    completedAt: null,
    createdAt: t,
    updatedAt: t,
    ...partial,
  };
}

export function newGoal(level: GoalLevel, periodStart: string, partial: Partial<Goal> = {}): Goal {
  const t = nowISO();
  return {
    id: uid(),
    title: "",
    description: "",
    level,
    periodStart,
    parentId: null,
    dueDate: null,
    color: "#789B85",
    done: false,
    completedAt: null,
    createdAt: t,
    updatedAt: t,
    ...partial,
  };
}

export function newEvent(partial: Partial<CalendarEvent> = {}): CalendarEvent {
  const t = nowISO();
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    id: uid(),
    title: "",
    type: "event",
    start: start.toISOString(),
    end: end.toISOString(),
    allDay: false,
    color: "#5B86A8",
    notes: "",
    recurrence: "none",
    recurrenceUntil: null,
    reminderMinutes: 15,
    createdAt: t,
    updatedAt: t,
    ...partial,
  };
}
