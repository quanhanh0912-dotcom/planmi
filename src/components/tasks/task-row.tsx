"use client";

import { CalendarClock, ListChecks, Paperclip, Repeat } from "lucide-react";
import type { Task } from "@/lib/types";
import { cn, fmt } from "@/lib/utils";
import { isOverdue } from "@/lib/logic";
import { useStore } from "@/store/store";
import { Badge, Checkbox } from "@/components/ui/primitives";
import { PRIORITY_COLOR, PRIORITY_LABEL } from "./task-dialog";

export function dueLabel(t: Task, today: string) {
  if (!t.dueDate) return null;
  if (t.dueDate === today) return "Hôm nay";
  const diff = Math.round((new Date(t.dueDate).getTime() - new Date(today).getTime()) / 86400000);
  if (diff === 1) return "Ngày mai";
  if (diff === -1) return "Hôm qua";
  return fmt(t.dueDate, "dd/MM");
}

export function TaskRow({ task, onOpen, compact = false, extra }: { task: Task; onOpen: () => void; compact?: boolean; extra?: React.ReactNode }) {
  const { setTaskStatus, today } = useStore();
  const done = task.status === "done";
  const overdue = isOverdue(task, today);
  const subDone = task.subtasks.filter((s) => s.done).length;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      className={cn("group flex cursor-pointer items-start gap-3 rounded-[10px] px-3 py-2.5 transition-colors hover:bg-card-muted", compact && "py-2")}
    >
      <Checkbox checked={done} onChange={(v) => setTaskStatus(task, v ? "done" : "todo")} label={`Hoàn thành ${task.title}`} className="mt-0.5" />
      <span className="mt-1.5 h-3 w-1 shrink-0 rounded-full" style={{ background: task.color }} />
      <div className="min-w-0 flex-1">
        <p className={cn(compact ? "text-[15px] font-medium leading-snug" : "text-sm leading-snug", done && "text-muted-fg line-through")}>{task.title}</p>
        {!compact || task.dueDate || task.subtasks.length ? (
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-fg">
            {task.dueDate && (
              <span className={cn("flex items-center gap-1", overdue && "font-medium text-danger")}>
                <CalendarClock className="size-3.5" />
                {overdue ? `Quá hạn · ${dueLabel(task, today)}` : dueLabel(task, today)}
              </span>
            )}
            {task.subtasks.length > 0 && (
              <span className="flex items-center gap-1">
                <ListChecks className="size-3.5" />
                {subDone}/{task.subtasks.length}
              </span>
            )}
            {!compact && task.status === "in_progress" && <Badge color="#2A9D97">Đang làm</Badge>}
            {!compact && task.recurrence !== "none" && <Repeat className="size-3.5" />}
            {!compact && task.attachments.length > 0 && <Paperclip className="size-3.5" />}
            {!compact && task.labels.map((l) => <span key={l}>#{l}</span>)}
          </div>
        ) : null}
      </div>
      {extra}
      {!compact && (
        <Badge color={PRIORITY_COLOR[task.priority]} className="shrink-0">
          {PRIORITY_LABEL[task.priority]}
        </Badge>
      )}
      {compact && task.priority === "high" && !done && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-danger" title="Ưu tiên cao" />}
    </div>
  );
}
