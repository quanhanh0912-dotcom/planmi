"use client";

import { useRouter } from "next/navigation";
import { CalendarClock, ListChecks, Paperclip, Play, Repeat, Timer } from "lucide-react";
import type { Task } from "@/lib/types";
import { cn, fmt } from "@/lib/utils";
import { isOverdue, taskActualMinutes } from "@/lib/logic";
import { useFocus } from "@/components/focus/focus-provider";
import { useToast } from "@/components/ui/toast";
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

/** Nút ▶: chọn nhiệm vụ cho Pomodoro, bắt đầu tính giờ và mở trang Pomodoro */
export function TaskPlayButton({ task }: { task: Task }) {
  const f = useFocus();
  const router = useRouter();
  const toast = useToast();
  const { setTaskStatus } = useStore();
  const active = f.state.taskId === task.id && f.state.status !== "idle";
  return (
    <button
      type="button"
      aria-label={active ? `Đang tính giờ: ${task.title}` : `Bắt đầu Pomodoro cho ${task.title}`}
      title={active ? "Đang tính giờ cho nhiệm vụ này" : "Bắt đầu tập trung cho nhiệm vụ này"}
      onClick={(e) => {
        e.stopPropagation();
        if (f.state.status !== "idle" && f.state.taskId !== task.id) {
          toast({ kind: "info", title: "Đồng hồ đang chạy cho việc khác", description: "Kết thúc phiên hiện tại rồi bấm ▶ lại nhé." });
          router.push("/focus");
          return;
        }
        if (f.state.status === "idle") {
          if (f.state.phase !== "focus") f.skipBreak();
          if (f.state.mode === "stopwatch") f.setMode("pomodoro");
          f.configure({ taskId: task.id });
          f.start();
          if (task.status === "todo") setTaskStatus(task, "in_progress");
        }
        router.push("/focus");
      }}
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full transition-colors",
        active ? "animate-pulse bg-primary-strong text-primary-fg" : "bg-secondary text-secondary-fg hover:bg-primary-strong hover:text-primary-fg",
      )}
    >
      {active ? <Timer className="size-4" /> : <Play className="size-3.5 translate-x-[1px] fill-current" />}
    </button>
  );
}

export function TaskRow({ task, onOpen, compact = false, extra }: { task: Task; onOpen: () => void; compact?: boolean; extra?: React.ReactNode }) {
  const { setTaskStatus, today, data } = useStore();
  const done = task.status === "done";
  const tracked = taskActualMinutes(task, data.focusSessions);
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
        {!compact || task.dueDate || task.subtasks.length || tracked > 0 ? (
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-fg">
            {task.dueDate && (
              <span className={cn("flex items-center gap-1", overdue && "font-medium text-danger")}>
                <CalendarClock className="size-3.5" />
                {overdue ? `Quá hạn · ${dueLabel(task, today)}` : dueLabel(task, today)}
              </span>
            )}
            {tracked > 0 && (
              <span className="flex items-center gap-1" title="Thời gian đã tập trung cho nhiệm vụ này">
                <Timer className="size-3.5" />
                {tracked >= 60 ? `${Math.floor(tracked / 60)} giờ ${tracked % 60 ? `${tracked % 60} phút` : ""}` : `${tracked} phút`}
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
      {!done && <TaskPlayButton task={task} />}
    </div>
  );
}
