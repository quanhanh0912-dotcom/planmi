"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, CheckSquare, Flame, Plus, Sprout, Timer } from "lucide-react";
import { useStore } from "@/store/store";
import { useQuickCreate } from "@/components/layout/quick-create";
import { Card, CardHeader, EmptyState, Input, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { FocusTimer } from "@/components/focus/focus-timer";
import { TaskRow } from "@/components/tasks/task-row";
import { FocusChart } from "@/components/dashboard/focus-chart";
import { Plant } from "@/components/garden/plant";
import { capitalize, fmt, formatHoursShort, greeting, hourIn, LEVEL_LABEL, parseDay, periodLabel, periodStartOf } from "@/lib/utils";
import { lastNDays, comparePriority, tasksForDay } from "@/lib/logic";
import { newTask } from "@/lib/defaults";
import type { GoalLevel } from "@/lib/types";

function GoalLevelCard({ level }: { level: GoalLevel }) {
  const { data, today, derived } = useStore();
  const { openGoal } = useQuickCreate();
  const ps = periodStartOf(level, parseDay(today), data.profile.weekStartsOn);
  const goals = data.goals.filter((g) => g.level === level && g.periodStart === ps);
  const avg = goals.length ? goals.reduce((a, g) => a + (derived.progress.get(g.id)?.progress ?? 0), 0) / goals.length : 0;
  return (
    <Card className="flex flex-1 flex-col">
      <CardHeader
        title={`Mục tiêu ${LEVEL_LABEL[level].toLowerCase()}`}
        subtitle={periodLabel(level, ps)}
        action={
          goals.length ? (
            <span className="tabular text-lg font-bold">{Math.round(avg * 100)}%</span>
          ) : (
            <Button variant="ghost" size="icon-sm" aria-label="Thêm mục tiêu" onClick={() => openGoal({ initial: { level, periodStart: ps } })}>
              <Plus />
            </Button>
          )
        }
      />
      <div className="px-5 pb-5">
        <Progress value={avg} />
        {goals.length ? (
          <ul className="mt-3 space-y-1.5">
            {goals.slice(0, 3).map((g) => {
              const info = derived.progress.get(g.id);
              return (
                <li key={g.id}>
                  <button onClick={() => openGoal({ goal: g })} className="flex w-full items-center gap-2 text-left text-sm hover:text-primary-strong">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: g.color }} />
                    <span className={`flex-1 truncate ${info?.complete ? "text-muted-fg line-through" : ""}`}>{g.title}</span>
                    <span className="tabular text-xs text-muted-fg">{Math.round((info?.progress ?? 0) * 100)}%</span>
                  </button>
                </li>
              );
            })}
            {goals.length > 3 && (
              <li>
                <Link href="/planner" className="text-xs text-muted-fg hover:text-fg">
                  +{goals.length - 3} mục tiêu khác →
                </Link>
              </li>
            )}
          </ul>
        ) : (
          <button onClick={() => openGoal({ initial: { level, periodStart: ps } })} className="mt-3 text-sm text-muted-fg hover:text-fg">
            + Đặt mục tiêu cho {LEVEL_LABEL[level].toLowerCase()} này
          </button>
        )}
      </div>
    </Card>
  );
}

const QUOTES = [
  "Mỗi ngày một chút, rồi bạn sẽ thấy mình đi rất xa.",
  "Hạt giống nhỏ hôm nay là khu rừng của ngày mai.",
  "Bắt đầu từ việc nhỏ nhất, nhưng hãy bắt đầu.",
  "Kỷ luật là cầu nối giữa mục tiêu và thành quả.",
  "Tập trung 25 phút còn hơn lo lắng cả ngày.",
  "Không cần hoàn hảo, chỉ cần tiến bộ hơn hôm qua.",
  "Việc khó nhất là mở sách ra. Phần còn lại sẽ dễ hơn.",
];

function TodayTasks() {
  const { data, today, tz, upsert } = useStore();
  const { openTask } = useQuickCreate();
  const [title, setTitle] = useState("");
  const tasks = useMemo(
    () =>
      tasksForDay(data.tasks, today, tz).sort(
        (a, b) => Number(a.status === "done") - Number(b.status === "done") || comparePriority(a, b),
      ),
    [data.tasks, today, tz],
  );
  const done = tasks.filter((t) => t.status === "done").length;
  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Nhiệm vụ hôm nay"
        icon={<CheckSquare />}
        subtitle={tasks.length ? `${done}/${tasks.length} đã hoàn thành` : undefined}
        action={
          <Link href="/tasks" className="text-xs text-muted-fg hover:text-fg">
            Tất cả →
          </Link>
        }
      />
      {tasks.length > 0 && <Progress value={tasks.length ? done / tasks.length : 0} className="mx-5 mb-2 h-1.5 w-auto" />}
      <div className="max-h-80 flex-1 overflow-y-auto px-2">
        {tasks.length === 0 ? (
          <EmptyState icon={<Sprout />} title="Hôm nay chưa có nhiệm vụ" description="Thêm một việc nhỏ để bắt đầu ngày mới thật nhẹ nhàng." className="py-6" />
        ) : (
          tasks.map((t) => <TaskRow key={t.id} task={t} compact onOpen={() => openTask({ task: t })} />)
        )}
      </div>
      <form
        className="flex gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          upsert("tasks", newTask({ title: title.trim(), dueDate: today }));
          setTitle("");
        }}
      >
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Thêm nhanh nhiệm vụ cho hôm nay…" className="h-9" />
        <Button type="submit" size="icon-sm" className="size-9" aria-label="Thêm">
          <Plus />
        </Button>
      </form>
    </Card>
  );
}

export default function DashboardPage() {
  const { data, today, tz, derived, displayName, mode } = useStore();
  const router = useRouter();
  const [hour, setHour] = useState(9);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHour(hourIn(new Date(), tz));
  }, [tz]);

  const week = useMemo(() => lastNDays(today, 7).map((d) => ({ day: d, minutes: (derived.focusByDay.get(d) ?? 0) / 60 })), [derived.focusByDay, today]);
  const weekTotal = week.reduce((a, d) => a + d.minutes, 0);
  const todayMin = (derived.focusByDay.get(today) ?? 0) / 60;
  const trees = useMemo(() => data.focusSessions.filter((s) => s.plantedSpecies).sort((a, b) => b.endedAt.localeCompare(a.endedAt)), [data.focusSessions]);
  const todayTasks = useMemo(() => tasksForDay(data.tasks, today, tz), [data.tasks, today, tz]);
  const doneToday = todayTasks.filter((t) => t.status === "done").length;
  const todayPct = todayTasks.length ? Math.round((doneToday / todayTasks.length) * 100) : 0;
  const quote = QUOTES[parseDay(today).getDate() % QUOTES.length];

  return (
    <div className="space-y-5">
      {/* Lời chào + streak + mục tiêu hôm nay */}
      <Card className="flex flex-col gap-5 p-6 md:flex-row md:items-center md:justify-between md:p-7">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-[32px] sm:leading-tight">
            {greeting(hour)}
            {displayName ? `, ${displayName}` : ""}!
          </h1>
          <p className="mt-1.5 text-sm text-muted-fg">{quote}</p>
          <p className="mt-1 text-xs text-muted-fg">{capitalize(fmt(today, "EEEE, dd/MM/yyyy"))}</p>
        </div>
        <div className="flex shrink-0 gap-3">
          <div className="flex min-w-32 flex-col justify-between rounded-[14px] bg-card-muted px-4 py-3">
            <p className="text-sm font-medium">Chuỗi ngày</p>
            <p className="tabular mt-2 flex items-center gap-1.5 text-3xl font-bold">
              <Flame className={derived.streak.activeToday ? "size-7 text-[#FF7036]" : "size-7 text-muted-fg"} />
              {derived.streak.current}
            </p>
            <p className="text-[11px] text-muted-fg">Dài nhất {derived.streak.longest} ngày</p>
          </div>
          <div className="flex min-w-32 flex-col justify-between rounded-[14px] bg-card-muted px-4 py-3">
            <p className="text-sm font-medium">Mục tiêu hôm nay</p>
            <p className="tabular mt-2 text-3xl font-bold">{todayPct}%</p>
            <p className="text-[11px] text-muted-fg">
              {doneToday}/{todayTasks.length} nhiệm vụ
            </p>
          </div>
        </div>
      </Card>

      {mode === "guest" && (
        <div className="flex flex-col gap-2 rounded-[12px] bg-secondary/60 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>Bạn đang dùng thử – dữ liệu lưu trên trình duyệt này. Đăng ký để lưu tiến trình và đồng bộ mọi thiết bị.</p>
          <Button size="sm" onClick={() => router.push("/register")}>Tạo tài khoản</Button>
        </div>
      )}

      {/* Nhiệm vụ hôm nay | Mục tiêu tháng + tuần */}
      <section className="grid gap-5 md:grid-cols-2">
        <TodayTasks />
        <div className="flex flex-col gap-5">
          <GoalLevelCard level="month" />
          <GoalLevelCard level="week" />
        </div>
      </section>

      {/* Thời gian học | Tập trung */}
      <section className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader
            title="Thời gian học"
            icon={<BarChart3 />}
            subtitle={`Hôm nay ${Math.round(todayMin)}/${data.profile.dailyGoalMinutes} phút · 7 ngày: ${formatHoursShort(weekTotal)} · tổng: ${formatHoursShort(derived.totalFocusSeconds / 60)}`}
          />
          <div className="px-3 pb-4">
            <FocusChart data={week} goal={data.profile.dailyGoalMinutes} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Tập trung" icon={<Timer />} action={<Link href="/focus" className="text-xs text-muted-fg hover:text-fg">Mở rộng →</Link>} />
          <div className="px-5 pb-5">
            <FocusTimer compact />
          </div>
        </Card>
      </section>

      {/* Khu vườn */}
      <Card>
        <CardHeader
          title="Khu vườn của bạn"
          icon={<Sprout />}
          subtitle={`${derived.treeCount} cây · ${trees.filter((t) => t.localDate === today).length} cây hôm nay`}
        />
        <div className="px-5 pb-5">
          <div className="relative flex min-h-44 flex-wrap items-end gap-1 overflow-hidden rounded-[14px] bg-gradient-to-b from-info-soft/60 via-secondary/40 to-secondary px-4 pt-6 pb-2">
            {trees.length === 0 ? (
              <div className="flex w-full items-center gap-4 pb-4">
                <Plant species="oak" stage={0} className="size-16" />
                <p className="text-sm text-muted-fg">Khu vườn đang chờ hạt giống đầu tiên. Hoàn thành một phiên tập trung từ 10 phút để trồng cây nhé!</p>
              </div>
            ) : (
              trees.slice(0, 40).map((t) => <Plant key={t.id} species={t.plantedSpecies!} stage={3} className="size-14" />)
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
