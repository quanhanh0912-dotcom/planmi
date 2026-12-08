"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, CalendarRange, CheckSquare, Flame, Plus, Sprout, Target, Timer } from "lucide-react";
import { useStore } from "@/store/store";
import { useQuickCreate } from "@/components/layout/quick-create";
import { Card, CardHeader, Checkbox, EmptyState, Input, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { FocusTimer } from "@/components/focus/focus-timer";
import { TaskRow } from "@/components/tasks/task-row";
import { FocusChart } from "@/components/dashboard/focus-chart";
import { StreakOverview } from "@/components/dashboard/streak-overview";
import { Plant } from "@/components/garden/plant";
import { GardenScene, defaultSpot } from "@/components/garden/garden-scene";
import { capitalize, cn, fmt, nowISO, formatHoursShort, greeting, hourIn, LEVEL_LABEL, parseDay, periodLabel, periodStartOf } from "@/lib/utils";
import { lastNDays, comparePriority, tasksForDay, treeTier } from "@/lib/logic";
import { newGoal, newTask } from "@/lib/defaults";
import type { GoalLevel } from "@/lib/types";

const TONE = { green: "#2F9E5B", amber: "#E0A100", teal: "#1F9C96", orange: "#FF7036", lime: "#4FAE24" };

function GoalLevelCard({ level, tone }: { level: GoalLevel; tone: string }) {
  const { data, today, derived, upsert } = useStore();
  const { openGoal } = useQuickCreate();
  const [title, setTitle] = useState("");
  const ps = periodStartOf(level, parseDay(today), data.profile.weekStartsOn);
  const goals = data.goals
    .filter((g) => g.level === level && g.periodStart === ps)
    .sort((x, y) => Number(x.done) - Number(y.done) || x.createdAt.localeCompare(y.createdAt));
  const doneCount = goals.filter((g) => g.done || derived.progress.get(g.id)?.complete).length;
  const avg = goals.length ? goals.reduce((a, g) => a + (g.done ? 1 : (derived.progress.get(g.id)?.progress ?? 0)), 0) / goals.length : 0;
  const add = () => {
    if (!title.trim()) return;
    upsert("goals", newGoal(level, ps, { title: title.trim(), color: tone }));
    setTitle("");
  };
  return (
    <Card className="flex flex-1 flex-col">
      <CardHeader
        title={`Mục tiêu ${LEVEL_LABEL[level].toLowerCase()}`}
        subtitle={goals.length ? `${periodLabel(level, ps)} · ${doneCount}/${goals.length} hoàn thành` : periodLabel(level, ps)}
        icon={level === "month" ? <CalendarRange /> : <Target />}
        tone={tone}
        action={goals.length ? <span className="tabular text-2xl font-extrabold" style={{ color: tone }}>{Math.round(avg * 100)}%</span> : undefined}
      />
      <div className="flex flex-1 flex-col px-5 pb-4">
        <Progress value={avg} color={tone} />
        {goals.length > 0 && (
          <ul className="mt-3 max-h-56 space-y-0.5 overflow-y-auto pr-1">
            {goals.map((g) => {
              const info = derived.progress.get(g.id);
              const done = g.done;
              return (
                <li key={g.id} className="group flex items-center gap-2.5 rounded-lg px-1 py-1.5 hover:bg-card-muted">
                  <Checkbox
                    checked={done}
                    onChange={(v) => upsert("goals", { ...g, done: v, completedAt: v ? nowISO() : null })}
                    label={`Hoàn thành mục tiêu ${g.title}`}
                  />
                  <button onClick={() => openGoal({ goal: g })} className="flex min-w-0 flex-1 items-center gap-2 text-left text-[15px]">
                    <span className={cn("flex-1 truncate", done && "text-muted-fg line-through")}>{g.title}</span>
                    {!done && (info?.taskCount || info?.childCount) ? (
                      <span className="tabular text-sm font-medium text-muted-fg">{Math.round((info?.progress ?? 0) * 100)}%</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <form
          className="mt-auto flex gap-2 pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`Thêm mục tiêu ${LEVEL_LABEL[level].toLowerCase()} này…`}
            className="h-9"
            aria-label={`Thêm mục tiêu ${LEVEL_LABEL[level].toLowerCase()}`}
          />
          <Button type="submit" size="icon-sm" className="size-9" aria-label="Thêm mục tiêu" disabled={!title.trim()}>
            <Plus />
          </Button>
        </form>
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
        tone={TONE.green}
        subtitle={tasks.length ? `${done}/${tasks.length} đã hoàn thành` : undefined}
        action={
          <Link href="/tasks" className="text-sm font-medium text-muted-fg hover:text-fg">
            Tất cả →
          </Link>
        }
      />
      {tasks.length > 0 && <Progress value={tasks.length ? done / tasks.length : 0} color={TONE.green} className="mx-5 mb-2 h-2 w-auto" />}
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
  const { data, today, tz, derived, displayName, pref } = useStore();
  const spots = useMemo(() => new Map(data.gardenSpots.map((g) => [g.id, g])), [data.gardenSpots]);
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
      <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#FFC700] via-[#FFD43B] to-[#FFE58A] p-6 text-[#0F3B27] shadow-pop md:p-8">
        <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-64 rounded-full bg-white/50 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-20 left-1/3 size-56 rounded-full bg-[#FF7036]/20 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className="hidden size-20 shrink-0 place-items-center rounded-[20px] bg-white/45 ring-1 ring-white/60 sm:grid">
              <Plant species="oak" stage={2} className="size-16" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex rounded-full bg-[#0F3B27] px-3 py-1 text-xs font-semibold text-white">
                {capitalize(fmt(today, "EEEE, dd/MM/yyyy"))}
              </span>
              <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-[32px] sm:leading-tight">
                {greeting(hour)}
                {displayName ? `, ${displayName}` : ""}! 🌱
              </h1>
              <p className="mt-1.5 text-[15px] font-medium text-[#0F3B27]/75">{quote}</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-3">
            <div className="flex min-w-36 flex-col justify-between rounded-[16px] bg-white/55 px-4 py-3 ring-1 ring-white/70 backdrop-blur-sm">
              <p className="text-sm font-semibold text-[#0F3B27]/80">Chuỗi ngày</p>
              <p className="tabular mt-2 flex items-center gap-1.5 text-3xl font-bold">
                <Flame className={derived.streak.activeToday ? "size-7 fill-[#FF7036]/30 text-[#FF7036]" : "size-7 text-[#0F3B27]/40"} />
                {derived.streak.current}
              </p>
              <p className="text-xs text-[#0F3B27]/65">Dài nhất {derived.streak.longest} ngày</p>
            </div>
            <div className="flex min-w-36 items-center gap-3 rounded-[16px] bg-white/55 px-4 py-3 ring-1 ring-white/70 backdrop-blur-sm">
              <svg viewBox="0 0 36 36" className="size-14 -rotate-90" aria-hidden>
                <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(15,59,39,0.12)" strokeWidth="4" />
                <circle cx="18" cy="18" r="15" fill="none" stroke="#0F3B27" strokeWidth="4" strokeLinecap="round" strokeDasharray={94.25} strokeDashoffset={94.25 * (1 - todayPct / 100)} className="transition-[stroke-dashoffset] duration-500" />
              </svg>
              <div>
                <p className="text-sm font-semibold text-[#0F3B27]/80">Mục tiêu hôm nay</p>
                <p className="tabular text-2xl font-bold">{todayPct}%</p>
                <p className="text-xs text-[#0F3B27]/65">
                  {doneToday}/{todayTasks.length} nhiệm vụ
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Nhiệm vụ hôm nay | Mục tiêu tháng + tuần */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 [&>*]:min-w-0">
        <TodayTasks />
        <div className="flex flex-col gap-5">
          <GoalLevelCard level="month" tone={TONE.amber} />
          <GoalLevelCard level="week" tone={TONE.teal} />
        </div>
      </section>

      {/* Thời gian học | Tập trung */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader
            title="Thời gian học"
            icon={<BarChart3 />}
            tone={TONE.orange}
            subtitle={`Hôm nay ${Math.round(todayMin)}/${data.profile.dailyGoalMinutes} phút · 7 ngày: ${formatHoursShort(weekTotal)} · tổng: ${formatHoursShort(derived.totalFocusSeconds / 60)}`}
          />
          <div className="px-3 pb-4">
            <FocusChart data={week} goal={data.profile.dailyGoalMinutes} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Tập trung" icon={<Timer />} tone={TONE.green} action={<Link href="/focus" className="text-sm font-medium text-muted-fg hover:text-fg">Mở rộng →</Link>} />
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
          tone={TONE.lime}
          subtitle={`${derived.treeCount} cây · ${trees.filter((t) => t.localDate === today).length} cây hôm nay`}
        />
        <div className="px-5 pb-5">
          {trees.length === 0 ? (
            <div className="relative flex min-h-40 items-center gap-4 overflow-hidden rounded-[16px] bg-gradient-to-b from-[#DFF7F5] via-[#EAF9EC] to-[#CFF1D2] px-5 dark:from-[#0b2f22] dark:via-[#0f3b27] dark:to-[#155034]">
              <Plant species="oak" stage={0} className="size-16" />
              <p className="text-sm text-muted-fg">Khu vườn đang chờ hạt giống đầu tiên. Hoàn thành một phiên tập trung từ 5 phút để trồng cây nhé!</p>
            </div>
          ) : (
            <Link href="/garden" className="block overflow-hidden rounded-[16px] transition hover:brightness-[1.02]" aria-label="Mở khu vườn">
              <GardenScene
                themeId={pref("gardenTheme")}
                className="block h-auto max-h-72 w-full"
                objects={[
                  ...trees.slice(0, 60).map((t, i, arr) => {
                    const sp = spots.get(t.id) ?? defaultSpot(t.id, i, arr.length);
                    return { id: t.id, kind: "tree" as const, ref: t.plantedSpecies!, x: sp.x, y: sp.y, tier: treeTier(t.focusSeconds) };
                  }),
                  ...data.purchases
                    .filter((p) => p.itemId.startsWith("decor:") && spots.has(p.id))
                    .map((p) => ({ id: p.id, kind: "decor" as const, ref: p.itemId, x: spots.get(p.id)!.x, y: spots.get(p.id)!.y })),
                ]}
              />
            </Link>
          )}
        </div>
      </Card>

      {/* Tổng quan chuỗi ngày học */}
      <StreakOverview />
    </div>
  );
}
