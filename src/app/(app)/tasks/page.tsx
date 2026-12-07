"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { CalendarDays, CalendarArrowUp, Columns3, List, ListChecks, Plus, Search, Sprout } from "lucide-react";
import type { Task, TaskStatus } from "@/lib/types";
import { useStore } from "@/store/store";
import { useQuickCreate } from "@/components/layout/quick-create";
import { Badge, Card, Checkbox, EmptyState, Input, PageHeader, Segmented, Select } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Popover, MenuItem } from "@/components/ui/popover";
import { TaskRow, dueLabel } from "@/components/tasks/task-row";
import { PRIORITY_COLOR, PRIORITY_LABEL, STATUS_LABEL } from "@/components/tasks/task-dialog";
import { addDaysKey, cn, LEVEL_LABEL } from "@/lib/utils";
import { comparePriority, isOverdue } from "@/lib/logic";
import { useToast } from "@/components/ui/toast";

const PmCalendar = dynamic(() => import("@/components/calendar/fc"), { ssr: false, loading: () => <p className="p-6 text-sm text-muted-fg">Đang tải lịch…</p> });

type View = "list" | "kanban" | "calendar";
type DateFilter = "all" | "today" | "week" | "overdue" | "nodate";
type Sort = "due" | "priority" | "created" | "title";

function MoveMenu({ task }: { task: Task }) {
  const { upsert, today } = useStore();
  const [custom, setCustom] = useState("");
  const move = (d: string | null) => upsert("tasks", { ...task, dueDate: d, startDate: task.startDate && d && task.startDate > d ? d : task.startDate });
  if (task.status === "done") return null;
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <Popover
        trigger={({ toggle }) => (
          <button onClick={toggle} className="mt-0.5 rounded-md p-1 text-muted-fg opacity-60 hover:bg-card hover:opacity-100 group-hover:opacity-100" aria-label="Dời ngày" title="Dời sang ngày khác">
            <CalendarArrowUp className="size-4" />
          </button>
        )}
      >
        {(close) => (
          <>
            <MenuItem onClick={() => (move(today), close())}>Hôm nay</MenuItem>
            <MenuItem onClick={() => (move(addDaysKey(today, 1)), close())}>Ngày mai</MenuItem>
            <MenuItem onClick={() => (move(addDaysKey(today, 7)), close())}>Tuần sau</MenuItem>
            <MenuItem onClick={() => (move(null), close())}>Bỏ deadline</MenuItem>
            <div className="p-1.5">
              <Input type="date" value={custom} onChange={(e) => setCustom(e.target.value)} className="h-8" />
              <Button size="sm" className="mt-1.5 w-full" disabled={!custom} onClick={() => (move(custom), close())}>
                Dời đến ngày này
              </Button>
            </div>
          </>
        )}
      </Popover>
    </div>
  );
}

function Kanban({ tasks }: { tasks: Task[] }) {
  const { setTaskStatus, upsert, today } = useStore();
  const { openTask } = useQuickCreate();
  const [over, setOver] = useState<TaskStatus | null>(null);
  const cols: TaskStatus[] = ["todo", "in_progress", "done"];
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {cols.map((col) => {
        const items = tasks.filter((t) => t.status === col).sort((a, b) => a.sortOrder - b.sortOrder);
        return (
          <div
            key={col}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(col);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const id = e.dataTransfer.getData("text/task");
              const t = tasks.find((x) => x.id === id);
              if (!t || t.status === col) return;
              if (col === "done") setTaskStatus(t, "done");
              else upsert("tasks", { ...t, status: col, completedAt: null, sortOrder: Date.now() });
            }}
            className={cn("flex min-h-60 flex-col rounded-[var(--radius-card)] bg-card-muted/70 p-3 transition-colors", over === col && "bg-secondary/70 ring-2 ring-primary/40")}
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <p className="text-sm font-semibold">
                {STATUS_LABEL[col]} <span className="ml-1 text-muted-fg">{items.length}</span>
              </p>
              {col !== "done" && (
                <Button variant="ghost" size="icon-sm" onClick={() => openTask({ initial: { status: col } })} aria-label="Thêm nhiệm vụ">
                  <Plus />
                </Button>
              )}
            </div>
            <div className="space-y-2">
              {items.map((t) => (
                <div
                  key={t.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/task", t.id)}
                  onClick={() => openTask({ task: t })}
                  className="cursor-grab rounded-[12px] border border-border bg-card p-3 shadow-soft active:cursor-grabbing"
                >
                  <div className="flex items-start gap-2">
                    <span className="mt-1 h-3 w-1 shrink-0 rounded-full" style={{ background: t.color }} />
                    <p className={cn("flex-1 text-sm", t.status === "done" && "text-muted-fg line-through")}>{t.title}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-fg">
                    <Badge color={PRIORITY_COLOR[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
                    {t.dueDate && <span className={cn(isOverdue(t, today) && "text-danger")}>{dueLabel(t, today)}</span>}
                    {t.subtasks.length > 0 && (
                      <span className="flex items-center gap-0.5">
                        <ListChecks className="size-3.5" />
                        {t.subtasks.filter((s) => s.done).length}/{t.subtasks.length}
                      </span>
                    )}
                    {t.labels.slice(0, 2).map((l) => (
                      <span key={l}>#{l}</span>
                    ))}
                  </div>
                </div>
              ))}
              {items.length === 0 && <p className="py-6 text-center text-xs text-muted-fg">Kéo thả nhiệm vụ vào đây</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TaskCalendar({ tasks }: { tasks: Task[] }) {
  const { upsert } = useStore();
  const { openTask } = useQuickCreate();
  const events = tasks
    .filter((t) => t.dueDate)
    .map((t) => ({
      id: t.id,
      title: t.title,
      start: t.dueDate!,
      allDay: true,
      color: t.status === "done" ? "#9DB3A6" : t.color,
      classNames: t.status === "done" ? ["line-through", "opacity-70"] : [],
    }));
  return (
    <Card className="p-3 sm:p-4">
      <PmCalendar
        initialView="dayGridMonth"
        headerToolbar={{ start: "prev,next today", center: "title", end: "" }}
        height="auto"
        editable
        events={events}
        dayMaxEvents={4}
        dateClick={(info) => openTask({ initial: { dueDate: info.dateStr.slice(0, 10) } })}
        eventClick={(info) => {
          const t = tasks.find((x) => x.id === info.event.id);
          if (t) openTask({ task: t });
        }}
        eventDrop={(info) => {
          const t = tasks.find((x) => x.id === info.event.id);
          if (!t || !info.event.start) return info.revert();
          const d = info.event.startStr.slice(0, 10);
          upsert("tasks", { ...t, dueDate: d, startDate: t.startDate && t.startDate > d ? d : t.startDate });
        }}
      />
      <p className="mt-2 text-xs text-muted-fg">Kéo thả nhiệm vụ để đổi deadline · Nhấn vào một ngày để tạo nhiệm vụ</p>
    </Card>
  );
}

export default function TasksPage() {
  const { data, today, upsert } = useStore();
  const { openTask } = useQuickCreate();
  const toast = useToast();
  const [view, setView] = useState<View>("list");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | TaskStatus>("all");
  const [priority, setPriority] = useState<"all" | Task["priority"]>("all");
  const [label, setLabel] = useState("all");
  const [goal, setGoal] = useState("all");
  const [dateF, setDateF] = useState<DateFilter>("all");
  const [sort, setSort] = useState<Sort>("due");
  const [showDone, setShowDone] = useState(true);

  const labels = useMemo(() => [...new Set(data.tasks.flatMap((t) => t.labels))].sort(), [data.tasks]);
  const weekEnd = addDaysKey(today, 7);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let xs = data.tasks.filter((t) => {
      if (s && ![t.title, t.notes, ...t.labels, ...t.subtasks.map((x) => x.title)].some((v) => v.toLowerCase().includes(s))) return false;
      if (status !== "all" && t.status !== status) return false;
      if (priority !== "all" && t.priority !== priority) return false;
      if (label !== "all" && !t.labels.includes(label)) return false;
      if (goal !== "all" && (goal === "none" ? t.goalId : t.goalId !== goal)) return false;
      if (dateF === "today" && t.dueDate !== today) return false;
      if (dateF === "week" && !(t.dueDate && t.dueDate >= today && t.dueDate <= weekEnd)) return false;
      if (dateF === "overdue" && !isOverdue(t, today)) return false;
      if (dateF === "nodate" && t.dueDate) return false;
      if (!showDone && view === "list" && t.status === "done") return false;
      return true;
    });
    xs = [...xs].sort((a, b) => {
      if (sort === "priority") return comparePriority(a, b) || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9");
      if (sort === "created") return b.createdAt.localeCompare(a.createdAt);
      if (sort === "title") return a.title.localeCompare(b.title, "vi");
      return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || comparePriority(a, b);
    });
    return xs;
  }, [data.tasks, q, status, priority, label, goal, dateF, sort, showDone, view, today, weekEnd]);

  const overdue = data.tasks.filter((t) => isOverdue(t, today));

  const groups = useMemo(() => {
    if (sort !== "due") return [{ key: "all", title: "", items: filtered }];
    const g: Record<string, Task[]> = { overdue: [], today: [], tomorrow: [], upcoming: [], nodate: [], done: [] };
    for (const t of filtered) {
      if (t.status === "done") g.done.push(t);
      else if (!t.dueDate) g.nodate.push(t);
      else if (t.dueDate < today) g.overdue.push(t);
      else if (t.dueDate === today) g.today.push(t);
      else if (t.dueDate === addDaysKey(today, 1)) g.tomorrow.push(t);
      else g.upcoming.push(t);
    }
    const titles: Record<string, string> = { overdue: "Quá hạn", today: "Hôm nay", tomorrow: "Ngày mai", upcoming: "Sắp tới", nodate: "Chưa có deadline", done: "Đã hoàn thành" };
    return Object.entries(g)
      .filter(([, v]) => v.length)
      .map(([k, v]) => ({ key: k, title: titles[k], items: k === "done" ? v.sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")) : v }));
  }, [filtered, sort, today]);

  const moveOverdue = () => {
    for (const t of overdue) upsert("tasks", { ...t, dueDate: today, startDate: t.startDate && t.startDate > today ? today : t.startDate });
    toast({ kind: "success", title: `Đã dời ${overdue.length} nhiệm vụ sang hôm nay` });
  };

  return (
    <div>
      <PageHeader
        title="Nhiệm vụ"
        description="Quản lý việc học, công việc và cuộc sống ở một nơi."
        actions={
          <>
            {overdue.length > 0 && (
              <Button variant="outline" onClick={moveOverdue}>
                <CalendarArrowUp /> Dời {overdue.length} việc quá hạn sang hôm nay
              </Button>
            )}
            <Button onClick={() => openTask()}>
              <Plus /> Nhiệm vụ mới
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-fg" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên, ghi chú, nhãn…" className="pl-9" />
        </div>
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: "list", label: "Danh sách", icon: <List /> },
            { value: "kanban", label: "Kanban", icon: <Columns3 /> },
            { value: "calendar", label: "Lịch", icon: <CalendarDays /> },
          ]}
        />
      </div>

      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Select value={dateF} onChange={(e) => setDateF(e.target.value as DateFilter)} aria-label="Lọc theo ngày">
          <option value="all">Mọi thời gian</option>
          <option value="today">Hôm nay</option>
          <option value="week">7 ngày tới</option>
          <option value="overdue">Quá hạn</option>
          <option value="nodate">Chưa có deadline</option>
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Lọc trạng thái">
          <option value="all">Mọi trạng thái</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} aria-label="Lọc ưu tiên">
          <option value="all">Mọi mức ưu tiên</option>
          {Object.entries(PRIORITY_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              Ưu tiên {v.toLowerCase()}
            </option>
          ))}
        </Select>
        <Select value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Lọc nhãn">
          <option value="all">Mọi nhãn</option>
          {labels.map((l) => (
            <option key={l} value={l}>
              #{l}
            </option>
          ))}
        </Select>
        <Select value={goal} onChange={(e) => setGoal(e.target.value)} aria-label="Lọc mục tiêu">
          <option value="all">Mọi mục tiêu</option>
          <option value="none">Không thuộc mục tiêu</option>
          {data.goals.map((g) => (
            <option key={g.id} value={g.id}>
              [{LEVEL_LABEL[g.level]}] {g.title}
            </option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sắp xếp" disabled={view !== "list"}>
          <option value="due">Sắp xếp: Deadline</option>
          <option value="priority">Sắp xếp: Ưu tiên</option>
          <option value="created">Sắp xếp: Mới tạo</option>
          <option value="title">Sắp xếp: Tên A–Z</option>
        </Select>
      </div>

      {view === "list" && (
        <>
          <label className="mb-3 flex w-fit items-center gap-2 text-sm text-muted-fg">
            <Checkbox size="sm" checked={showDone} onChange={setShowDone} /> Hiện nhiệm vụ đã hoàn thành
          </label>
          {filtered.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Sprout />}
                title={data.tasks.length ? "Không có nhiệm vụ phù hợp bộ lọc" : "Chưa có nhiệm vụ nào"}
                description={data.tasks.length ? "Thử bỏ bớt bộ lọc nhé." : "Tạo nhiệm vụ đầu tiên và chia nhỏ nó thành từng bước."}
                action={!data.tasks.length && <Button onClick={() => openTask()}><Plus /> Tạo nhiệm vụ</Button>}
              />
            </Card>
          ) : (
            <div className="space-y-5">
              {groups.map((g) => (
                <section key={g.key}>
                  {g.title && (
                    <p className={cn("mb-1.5 px-1 text-xs font-semibold tracking-wide uppercase", g.key === "overdue" ? "text-danger" : "text-muted-fg")}>
                      {g.title} · {g.items.length}
                    </p>
                  )}
                  <Card className="p-1.5">
                    {g.items.map((t) => (
                      <TaskRow key={t.id} task={t} onOpen={() => openTask({ task: t })} extra={<MoveMenu task={t} />} />
                    ))}
                  </Card>
                </section>
              ))}
            </div>
          )}
        </>
      )}
      {view === "kanban" && <Kanban tasks={filtered} />}
      {view === "calendar" && <TaskCalendar tasks={filtered} />}
    </div>
  );
}
