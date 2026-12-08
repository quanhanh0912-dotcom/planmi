import type {
  CalendarEvent,
  Habit,
  LibraryItem,
  Note,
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
    habits: [],
    habitLogs: [],
    notes: [],
    library: [],
    purchases: [],
    coinAdjustments: [],
    gardenSpots: [],
    prefs: [],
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
    color: "#2F9E5B",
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
    color: "#2F9E5B",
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
    color: "#2A9D97",
    notes: "",
    recurrence: "none",
    recurrenceUntil: null,
    reminderMinutes: 15,
    createdAt: t,
    updatedAt: t,
    ...partial,
  };
}

export function newHabit(partial: Partial<Habit> = {}): Habit {
  const t = nowISO();
  return {
    id: uid(),
    title: "",
    description: "",
    icon: "🌱",
    color: "#2F9E5B",
    frequency: "daily",
    daysOfWeek: [1, 2, 3, 4, 5],
    timesPerWeek: 3,
    target: 1,
    unit: "",
    reminderTime: null,
    startDate: t.slice(0, 10),
    archived: false,
    sortOrder: Date.now(),
    createdAt: t,
    updatedAt: t,
    ...partial,
  };
}

export function newNote(partial: Partial<Note> = {}): Note {
  const t = nowISO();
  return {
    id: uid(),
    title: "",
    content: "",
    plainText: "",
    folder: "",
    labels: [],
    pinned: false,
    color: "",
    goalId: null,
    documentId: null,
    createdAt: t,
    updatedAt: t,
    ...partial,
  };
}

export function newLibraryItem(partial: Partial<LibraryItem> = {}): LibraryItem {
  const t = nowISO();
  return {
    id: uid(),
    title: "",
    kind: "link",
    url: "",
    storagePath: null,
    fileName: "",
    mimeType: "",
    size: 0,
    folder: "",
    labels: [],
    favorite: false,
    notes: "",
    taskId: null,
    lastOpenedAt: null,
    createdAt: t,
    updatedAt: t,
    ...partial,
  };
}
