"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { CalendarEvent, Goal, Task } from "@/lib/types";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { GoalDialog } from "@/components/planner/goal-dialog";
import { EventDialog } from "@/components/calendar/event-dialog";

interface QuickCreate {
  openTask: (opts?: { task?: Task; initial?: Partial<Task> }) => void;
  openGoal: (opts?: { goal?: Goal; initial?: Partial<Goal> }) => void;
  openEvent: (opts?: { event?: CalendarEvent; initial?: Partial<CalendarEvent> }) => void;
}

const Ctx = createContext<QuickCreate | null>(null);

export function useQuickCreate() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useQuickCreate outside provider");
  return v;
}

export function QuickCreateProvider({ children }: { children: ReactNode }) {
  const [task, setTask] = useState<{ open: boolean; task?: Task; initial?: Partial<Task>; key: number }>({ open: false, key: 0 });
  const [goal, setGoal] = useState<{ open: boolean; goal?: Goal; initial?: Partial<Goal>; key: number }>({ open: false, key: 0 });
  const [event, setEvent] = useState<{ open: boolean; event?: CalendarEvent; initial?: Partial<CalendarEvent>; key: number }>({ open: false, key: 0 });

  const openTask = useCallback<QuickCreate["openTask"]>((o) => setTask((s) => ({ open: true, ...o, key: s.key + 1 })), []);
  const openGoal = useCallback<QuickCreate["openGoal"]>((o) => setGoal((s) => ({ open: true, ...o, key: s.key + 1 })), []);
  const openEvent = useCallback<QuickCreate["openEvent"]>((o) => setEvent((s) => ({ open: true, ...o, key: s.key + 1 })), []);

  return (
    <Ctx.Provider value={{ openTask, openGoal, openEvent }}>
      {children}
      <TaskDialog key={`t${task.key}`} open={task.open} task={task.task} initial={task.initial} onClose={() => setTask((s) => ({ ...s, open: false }))} />
      <GoalDialog key={`g${goal.key}`} open={goal.open} goal={goal.goal} initial={goal.initial} onClose={() => setGoal((s) => ({ ...s, open: false }))} />
      <EventDialog key={`e${event.key}`} open={event.open} event={event.event} initial={event.initial} onClose={() => setEvent((s) => ({ ...s, open: false }))} />
    </Ctx.Provider>
  );
}
