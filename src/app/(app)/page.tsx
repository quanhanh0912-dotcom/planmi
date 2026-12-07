"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, CalendarDays, CalendarPlus, CheckSquare, Clock, Coins, Flame, NotebookPen, Plus, Sprout, Target, Timer, TreePine } from "lucide-react";
import { useStore } from "@/store/store";
import { useQuickCreate } from "@/components/layout/quick-create";
import { Card, CardHeader, EmptyState, Input, Progress, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { FocusTimer } from "@/components/focus/focus-timer";
import { MiniCalendar } from "@/components/calendar/mini-calendar";
import { TaskRow } from "@/components/tasks/task-row";
import { FocusChart } from "@/components/dashboard/focus-chart";
import { Plant } from "@/components/garden/plant";
import { capitalize, fmt, formatHoursShort, greeting, hourIn, LEVEL_LABEL, parseDay, periodLabel, periodStartOf } from "@/lib/utils";
import { lastNDays, comparePriority, tasksForDay } from "@/lib/logic";
import { newTask } from "@/lib/defaults";
import type { GoalLevel } from "@/lib/types";

function Stat({ icon, label, value, hint, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: string; tone: string }) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <span className="hidden size-11 shrink-0 items-center sm:flex justify-center rounded-[12px] [&_svg]:size-5" style={{ background: `color-mix(in srgb, ${tone} 16%, transparent)`, color: tone }}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-fg">{label}</p>
        <p className="tabular text-xl font-semibold">{value}</p>
        {hint && <p className="truncate text-[11px] text-muted-fg">{hint}</p>}
      </div>
    </Card>
  );
}

function GoalsCard() {
  const { data, today, derived } = useStore();
  const { openGoal } = useQuickCreate();
  const ws = data.profile.weekStartsOn;
  const levels: GoalLevel[] = ["month", "week", "day"];
  return (
    <Card>
      <CardHeader
        title="Mục tiêu"
        icon={<Target />}
        action={
          <Link href="/planner" className="text-xs text-muted-fg hover:text-fg">
            Xem kế hoạch →
          </Link>
        }
      />
      <div className="grid gap-4 px-5 pb-5">
        {levels.map((lvl) => {
          const ps = periodStartOf(lvl, parseDay(today), ws);
          const goals = data.goals.filter((g) => g.level === lvl && g.periodStart === ps);
          const avg = goals.length ? goals.reduce((a, g) => a + (derived.progress.get(g.id)?.progress ?? 0), 0) / goals.length : 0;
          return (
            <div key={lvl}>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="font-medium">Mục tiêu {LEVEL_LABEL[lvl].toLowerCase()}</span>
                <span className="tabular text-xs text-muted-fg">{goals.length ? `${Math.round(avg * 100)}%` : ""}</span>
              </div>
              <Progress value={avg} />
              {goals.length ? (
                <ul className="mt-2 space-y-1">
                  {goals.slice(0, 3).map((g) => {
                    const info = derived.progress.get(g.id);
                    return (
                      <li key={g.id}>
                        <button onClick={() => openGoal({ goal: g })} className="flex w-full items-center gap-2 text-left text-xs text-muted-fg hover:text-fg">
                          <span className="size-1.5 shrink-0 rounded-full" style={{ background: g.color }} />
                          <span className={`flex-1 truncate ${info?.complete ? "line-through" : ""}`}>{g.title}</span>
                          <span className="tabular">{Math.round((info?.progress ?? 0) * 100)}%</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <button onClick={() => openGoal({ initial: { level: lvl, periodStart: ps } })} className="mt-1.5 text-xs text-primary-strong hover:underline">
                  + Đặt mục tiêu cho {periodLabel(lvl, ps).toLowerCase()}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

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

function QuickNote() {
  const { data, updateProfile } = useStore();
  const [text, setText] = useState(data.profile.quickNote);
  const [saved, setSaved] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    // Đồng bộ khi dữ liệu thay đổi từ thiết bị khác
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setText(data.profile.quickNote);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.profile.quickNote]);
  return (
    <Card>
      <CardHeader title="Ghi chú nhanh" icon={<NotebookPen />} action={<span className="text-[11px] text-muted-fg">{saved ? "Đã lưu" : "Đang lưu…"}</span>} />
      <div className="px-5 pb-5">
        <Textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setSaved(false);
            if (timer.current) clearTimeout(timer.current);
            const v = e.target.value;
            timer.current = setTimeout(() => {
              updateProfile({ quickNote: v });
              setSaved(true);
            }, 600);
          }}
          placeholder="Ý tưởng, việc cần nhớ…"
          className="min-h-28 resize-none border-dashed bg-card-muted/50"
        />
      </div>
    </Card>
  );
}

export default function DashboardPage() {
  const { data, today, tz, derived, displayName, mode } = useStore();
  const { openTask, openGoal, openEvent } = useQuickCreate();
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

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm text-muted-fg">{capitalize(fmt(today, "EEEE, dd 'tháng' MM, yyyy"))}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            {greeting(hour)}{displayName ? `, ${displayName}` : ""}! 🌱
          </h1>
          <p className="mt-1 text-sm text-muted-fg">
            {todayMin >= data.profile.dailyGoalMinutes
              ? "Bạn đã đạt mục tiêu học hôm nay. Tuyệt vời!"
              : `Hôm nay bạn đã tập trung ${Math.round(todayMin)}/${data.profile.dailyGoalMinutes} phút. Plan your day. Grow your way.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => openTask({ initial: { dueDate: today } })}>
            <CheckSquare /> Nhiệm vụ
          </Button>
          <Button variant="outline" onClick={() => openGoal()}>
            <Target /> Mục tiêu
          </Button>
          <Button variant="outline" onClick={() => openEvent()}>
            <CalendarPlus /> Sự kiện
          </Button>
        </div>
      </section>

      {mode === "guest" && (
        <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-dashed border-primary/50 bg-secondary/40 px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>Bạn đang dùng thử – dữ liệu được lưu trên trình duyệt này. Đăng ký để lưu tiến trình và đồng bộ mọi thiết bị.</p>
          <Button size="sm" onClick={() => router.push("/register")}>Tạo tài khoản</Button>
        </div>
      )}

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={<Flame />} label="Chuỗi ngày học" value={`${derived.streak.current} ngày`} hint={`Dài nhất: ${derived.streak.longest} ngày`} tone="#FF7036" />
        <Stat icon={<Coins />} label="Số xu" value={derived.coins.total} hint="1 xu mỗi 10 phút tập trung" tone="#C99A3B" />
        <Stat icon={<TreePine />} label="Cây đã trồng" value={derived.treeCount} hint={`${trees.filter((t) => t.localDate === today).length} cây hôm nay`} tone="#2F9E5B" />
        <Stat icon={<Clock />} label="Tổng thời gian học" value={formatHoursShort(derived.totalFocusSeconds / 60)} hint={`${formatHoursShort(weekTotal)} trong 7 ngày qua`} tone="#2A9D97" />
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="grid gap-6 md:grid-cols-2">
            <TodayTasks />
            <GoalsCard />
          </div>
          <Card>
            <CardHeader title="Thời gian học 7 ngày gần nhất" icon={<BarChart3 />} subtitle={`Tổng ${formatHoursShort(weekTotal)} · trung bình ${Math.round(weekTotal / 7)} phút/ngày`} />
            <div className="px-3 pb-4">
              <FocusChart data={week} goal={data.profile.dailyGoalMinutes} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Khu vườn của bạn" icon={<Sprout />} subtitle={`${derived.treeCount} cây`} />
            <div className="px-5 pb-5">
              {trees.length === 0 ? (
                <div className="flex items-center gap-4 rounded-xl bg-gradient-to-b from-secondary/40 to-secondary/80 p-4">
                  <Plant species="oak" stage={0} className="size-16" />
                  <p className="text-sm text-muted-fg">Khu vườn đang chờ hạt giống đầu tiên. Hoàn thành một phiên tập trung từ 10 phút để trồng cây nhé!</p>
                </div>
              ) : (
                <div className="flex flex-wrap items-end gap-1 rounded-xl bg-gradient-to-b from-transparent to-secondary/70 px-3 pt-2 pb-1">
                  {trees.slice(0, 24).map((s) => (
                    <Plant key={s.id} species={s.plantedSpecies!} stage={3} className="size-12" />
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Tập trung" icon={<Timer />} action={<Link href="/focus" className="text-xs text-muted-fg hover:text-fg">Mở rộng →</Link>} />
            <div className="px-5 pb-5">
              <FocusTimer compact />
            </div>
          </Card>
          <Card>
            <CardHeader title="Lịch cá nhân" icon={<CalendarDays />} />
            <div className="px-4 pb-4">
              <MiniCalendar onSelect={(d) => router.push(`/calendar?date=${d}`)} />
            </div>
          </Card>
          <QuickNote />
        </div>
      </section>
    </div>
  );
}
