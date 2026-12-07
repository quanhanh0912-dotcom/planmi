"use client";

import { useMemo, useState } from "react";
import { Archive, Bell, Check, ChevronDown, Flame, Minus, Pencil, Plus, Repeat, Target, TrendingUp } from "lucide-react";
import type { Habit } from "@/lib/types";
import { useStore } from "@/store/store";
import { Card, CardHeader, EmptyState, PageHeader, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { HabitDialog } from "@/components/habits/habit-dialog";
import {
  HABIT_TEMPLATES,
  WEEKDAY_SHORT,
  doneOn,
  frequencyLabel,
  habitStats,
  heatmapWeeks,
  indexLogs,
  isScheduled,
  logId,
  targetLabel,
  valueOn,
  weekDays,
  type HabitStats,
  type LogIndex,
} from "@/lib/habits";
import { capitalize, cn, fmt, nowISO } from "@/lib/utils";

function useSetValue() {
  const { upsert, remove, data } = useStore();
  return (h: Habit, date: string, value: number) => {
    const id = logId(h.id, date);
    const v = Math.max(0, Math.round(value * 100) / 100);
    if (v === 0) {
      if (data.habitLogs.some((l) => l.id === id)) remove("habitLogs", id);
      return;
    }
    const prev = data.habitLogs.find((l) => l.id === id);
    upsert("habitLogs", { id, habitId: h.id, date, value: v, note: prev?.note ?? "", updatedAt: nowISO() });
  };
}

function DayCell({ h, date, idx, today, size = "md" }: { h: Habit; date: string; idx: LogIndex; today: string; size?: "md" | "sm" }) {
  const setValue = useSetValue();
  const future = date > today;
  const scheduled = isScheduled(h, date);
  const v = valueOn(idx, h, date);
  const done = v >= h.target;
  const partial = !done && v > 0 ? v / h.target : 0;
  const label = `${capitalize(fmt(date, "EEEE dd/MM"))}${done ? " – đã hoàn thành" : partial ? ` – ${v}/${h.target} ${h.unit}` : ""}`;
  return (
    <button
      type="button"
      disabled={future || date < h.startDate}
      title={label}
      aria-label={label}
      aria-pressed={done}
      onClick={(e) => {
        e.stopPropagation();
        setValue(h, date, done ? 0 : h.target);
      }}
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-full transition disabled:cursor-not-allowed",
        size === "md" ? "size-9" : "size-7",
        done ? "text-white shadow-soft" : scheduled ? "border-2 border-dashed border-border-strong hover:border-solid" : "border border-border/60 opacity-50",
        future && "opacity-30",
      )}
      style={done ? { background: h.color } : partial ? { borderColor: h.color, borderStyle: "solid", background: `color-mix(in srgb, ${h.color} ${Math.round(partial * 40)}%, transparent)` } : undefined}
    >
      {done && <Check className={size === "md" ? "size-4" : "size-3.5"} strokeWidth={3} />}
    </button>
  );
}

function Stepper({ h, idx, today }: { h: Habit; idx: LogIndex; today: string }) {
  const setValue = useSetValue();
  const v = valueOn(idx, h, today);
  const step = h.target >= 20 ? 5 : 1;
  return (
    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <Button variant="outline" size="icon-sm" aria-label="Giảm" disabled={v <= 0} onClick={() => setValue(h, today, v - step)}>
        <Minus />
      </Button>
      <input
        type="number"
        min={0}
        value={v}
        aria-label={`Đã làm hôm nay (${h.unit})`}
        onChange={(e) => setValue(h, today, Number(e.target.value) || 0)}
        className="tabular h-8 w-14 rounded-[8px] border border-border bg-card text-center text-sm font-semibold focus:border-primary focus:outline-none"
      />
      <Button variant="outline" size="icon-sm" aria-label="Tăng" onClick={() => setValue(h, today, v + step)}>
        <Plus />
      </Button>
      <span className="ml-1 text-sm whitespace-nowrap text-muted-fg">
        / {h.target} {h.unit}
      </span>
    </div>
  );
}

function HabitCard({ h, idx, stats, today, days, onOpen }: { h: Habit; idx: LogIndex; stats: HabitStats; today: string; days: string[]; onOpen: () => void }) {
  const setValue = useSetValue();
  const quantitative = h.target > 1 || !!h.unit;
  const todayV = valueOn(idx, h, today);
  const scheduledToday = isScheduled(h, today);
  return (
    <Card className="cursor-pointer p-4 transition hover:shadow-pop sm:p-5" onClick={onOpen}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] text-2xl" style={{ background: `color-mix(in srgb, ${h.color} 16%, transparent)` }}>
            {h.icon}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-bold">{h.title}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm text-muted-fg">
              <span className="flex items-center gap-1">
                <Repeat className="size-3.5" />
                {frequencyLabel(h)}
              </span>
              {targetLabel(h) && (
                <span className="flex items-center gap-1">
                  <Target className="size-3.5" />
                  {targetLabel(h)}
                </span>
              )}
              {h.reminderTime && (
                <span className="flex items-center gap-1">
                  <Bell className="size-3.5" />
                  {h.reminderTime}
                </span>
              )}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end">
            <span className={cn("tabular flex items-center gap-1 text-xl font-extrabold", stats.current ? "text-[#FF7036]" : "text-muted-fg")}>
              <Flame className={cn("size-5", stats.current && "fill-[#FF7036]/25")} />
              {stats.current}
            </span>
            <span className="text-xs text-muted-fg">{stats.unit} liên tiếp</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 lg:justify-end">
          <div className="flex gap-1.5">
            {days.map((d) => (
              <div key={d} className="flex flex-col items-center gap-1">
                <span className={cn("text-[11px] font-semibold", d === today ? "text-fg" : "text-muted-fg")}>{WEEKDAY_SHORT[new Date(d + "T00:00").getDay()]}</span>
                <DayCell h={h} date={d} idx={idx} today={today} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-border pt-3.5 sm:flex-row sm:items-center sm:justify-between">
        {quantitative ? (
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <Stepper h={h} idx={idx} today={today} />
            <Progress value={todayV / h.target} color={h.color} className="sm:max-w-56" />
          </div>
        ) : (
          <Button
            variant={stats.doneToday ? "secondary" : "primary"}
            size="sm"
            className="self-start"
            onClick={(e) => {
              e.stopPropagation();
              setValue(h, today, stats.doneToday ? 0 : 1);
            }}
          >
            <Check /> {stats.doneToday ? "Đã hoàn thành hôm nay" : scheduledToday ? "Check-in hôm nay" : "Làm thêm hôm nay"}
          </Button>
        )}
        <p className="text-sm text-muted-fg">
          {h.frequency === "weekly" ? (
            <>
              Tuần này <b className="text-fg">{stats.thisWeek}/{h.timesPerWeek}</b> lần ·{" "}
            </>
          ) : null}
          Duy trì 30 ngày <b className="text-fg">{Math.round(stats.rate30 * 100)}%</b>
        </p>
      </div>
    </Card>
  );
}

function HabitDetail({ h, onClose, onEdit }: { h: Habit; onClose: () => void; onEdit: () => void }) {
  const { data, today } = useStore();
  const ws = data.profile.weekStartsOn;
  const idx = useMemo(() => indexLogs(data.habitLogs), [data.habitLogs]);
  const stats = habitStats(h, idx, data.habitLogs, today, ws);
  const weeks = heatmapWeeks(today, 20, ws);
  const history = data.habitLogs
    .filter((l) => l.habitId === h.id)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10);
  const tiles = [
    { label: "Chuỗi hiện tại", value: `${stats.current} ${stats.unit}` },
    { label: "Chuỗi dài nhất", value: `${stats.longest} ${stats.unit}` },
    { label: "Duy trì 30 ngày", value: `${Math.round(stats.rate30 * 100)}%` },
    { label: "Duy trì từ đầu", value: `${Math.round(stats.rateAll * 100)}%` },
    { label: "Số lần hoàn thành", value: String(stats.totalDone) },
    ...(h.unit ? [{ label: `Tổng ${h.unit}`, value: String(Math.round(stats.totalValue)) }] : []),
  ];
  const rows = ws === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <span className="text-xl">{h.icon}</span> {h.title}
        </span>
      }
      footer={
        <Button variant="outline" onClick={onEdit}>
          <Pencil /> Chỉnh sửa
        </Button>
      }
    >
      <p className="text-sm text-muted-fg">
        {frequencyLabel(h)}
        {targetLabel(h) && ` · ${targetLabel(h)} mỗi lần`} · bắt đầu {fmt(h.startDate, "dd/MM/yyyy")}
      </p>
      {h.description && <p className="mt-2 rounded-[10px] bg-card-muted px-3 py-2 text-sm">{h.description}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-[12px] bg-card-muted px-3.5 py-2.5">
            <p className="tabular text-xl font-extrabold">{t.value}</p>
            <p className="text-xs text-muted-fg">{t.label}</p>
          </div>
        ))}
      </div>
      <p className="mt-5 mb-2 text-sm font-bold">Lịch sử 20 tuần</p>
      <div className="overflow-x-auto pb-1">
        <div className="flex gap-1">
          <div className="mr-1 flex flex-col gap-1">
            {rows.map((r) => (
              <span key={r} className="flex h-4 items-center text-[10px] text-muted-fg">
                {WEEKDAY_SHORT[r]}
              </span>
            ))}
          </div>
          {weeks.map((col) => (
            <div key={col[0]} className="flex flex-col gap-1">
              {col.map((d) => {
                const v = valueOn(idx, h, d);
                const ratio = Math.min(1, v / h.target);
                const sched = isScheduled(h, d);
                return (
                  <span
                    key={d}
                    title={`${fmt(d, "dd/MM/yyyy")}: ${v ? `${v}${h.unit ? " " + h.unit : ""}` : "chưa làm"}`}
                    className={cn("size-4 rounded-[4px]", d > today && "opacity-30", !v && (sched && d >= h.startDate ? "bg-card-muted ring-1 ring-border" : "bg-card-muted/50"))}
                    style={v ? { background: `color-mix(in srgb, ${h.color} ${Math.round(25 + ratio * 75)}%, transparent)` } : undefined}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-5 mb-1 text-sm font-bold">Lần gần đây</p>
      {history.length ? (
        <ul className="divide-y divide-border text-sm">
          {history.map((l) => (
            <li key={l.id} className="flex justify-between py-2">
              <span>{capitalize(fmt(l.date, "EEEE, dd/MM"))}</span>
              <span className={cn("tabular font-semibold", l.value >= h.target ? "text-primary-strong" : "text-muted-fg")}>
                {l.value}
                {h.unit ? ` ${h.unit}` : ""} {l.value >= h.target ? "✓" : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-fg">Chưa có lần check-in nào.</p>
      )}
    </Dialog>
  );
}

export default function HabitsPage() {
  const { data, today } = useStore();
  const ws = data.profile.weekStartsOn;
  const [dialog, setDialog] = useState<{ habit?: Habit | null; initial?: Partial<Habit> } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const idx = useMemo(() => indexLogs(data.habitLogs), [data.habitLogs]);
  const habits = useMemo(() => [...data.habits].sort((a, b) => a.sortOrder - b.sortOrder), [data.habits]);
  const active = habits.filter((h) => !h.archived);
  const archived = habits.filter((h) => h.archived);
  const statsMap = useMemo(() => new Map(habits.map((h) => [h.id, habitStats(h, idx, data.habitLogs, today, ws)])), [habits, idx, data.habitLogs, today, ws]);
  const days = weekDays(today, ws);

  const dueToday = active.filter((h) => isScheduled(h, today) && h.frequency !== "weekly");
  const weeklyOpen = active.filter((h) => h.frequency === "weekly" && (statsMap.get(h.id)?.thisWeek ?? 0) < h.timesPerWeek);
  const todayList = [...dueToday, ...weeklyOpen];
  const doneCount = todayList.filter((h) => doneOn(idx, h, today)).length;
  const bestStreak = active.reduce((m, h) => Math.max(m, statsMap.get(h.id)?.current ?? 0), 0);
  const avgRate = active.length ? active.reduce((a, h) => a + (statsMap.get(h.id)?.rate30 ?? 0), 0) / active.length : 0;
  const detail = detailId ? data.habits.find((h) => h.id === detailId) : null;

  return (
    <div>
      <PageHeader
        title="Thói quen"
        description="Xây dựng thói quen nhỏ mỗi ngày, theo dõi chuỗi và tỷ lệ duy trì."
        actions={
          <Button onClick={() => setDialog({})}>
            <Plus /> Thói quen mới
          </Button>
        }
      />

      {active.length > 0 && (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <Card className="flex items-center gap-4 p-4">
            <svg viewBox="0 0 36 36" className="size-14 -rotate-90" aria-hidden>
              <circle cx="18" cy="18" r="15" fill="none" stroke="var(--secondary)" strokeWidth="4" />
              <circle cx="18" cy="18" r="15" fill="none" stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" strokeDasharray={94.25} strokeDashoffset={94.25 * (1 - (todayList.length ? doneCount / todayList.length : 0))} className="transition-[stroke-dashoffset] duration-500" />
            </svg>
            <div>
              <p className="tabular text-2xl font-extrabold">
                {doneCount}/{todayList.length}
              </p>
              <p className="text-sm text-muted-fg">Hoàn thành hôm nay</p>
            </div>
          </Card>
          <Card className="flex items-center gap-4 p-4">
            <span className="flex size-14 items-center justify-center rounded-[16px] bg-[#FF7036]/15 text-[#FF7036]">
              <Flame className="size-7" />
            </span>
            <div>
              <p className="tabular text-2xl font-extrabold">{bestStreak}</p>
              <p className="text-sm text-muted-fg">Chuỗi dài nhất đang giữ</p>
            </div>
          </Card>
          <Card className="flex items-center gap-4 p-4">
            <span className="flex size-14 items-center justify-center rounded-[16px] bg-info-soft text-[#1F9C96]">
              <TrendingUp className="size-7" />
            </span>
            <div>
              <p className="tabular text-2xl font-extrabold">{Math.round(avgRate * 100)}%</p>
              <p className="text-sm text-muted-fg">Tỷ lệ duy trì 30 ngày</p>
            </div>
          </Card>
        </div>
      )}

      {active.length === 0 ? (
        <Card className="p-6">
          <EmptyState icon={<Repeat />} title="Chưa có thói quen nào" description="Bắt đầu với một thói quen thật nhỏ. Bạn có thể chọn nhanh một gợi ý bên dưới." />
          <div className="mx-auto mt-2 grid max-w-2xl gap-2.5 sm:grid-cols-3">
            {HABIT_TEMPLATES.map((t) => (
              <button
                key={t.title}
                onClick={() => setDialog({ initial: { title: t.title, icon: t.icon, target: t.target, unit: t.unit, color: t.color } })}
                className="flex items-center gap-3 rounded-[14px] border border-border p-3 text-left transition hover:border-primary hover:bg-card-muted"
              >
                <span className="flex size-10 items-center justify-center rounded-[12px] text-xl" style={{ background: `color-mix(in srgb, ${t.color} 16%, transparent)` }}>
                  {t.icon}
                </span>
                <span>
                  <span className="block font-semibold">{t.title}</span>
                  <span className="text-xs text-muted-fg">{t.target > 1 ? `${t.target} ${t.unit} mỗi ngày` : "Mỗi ngày"}</span>
                </span>
              </button>
            ))}
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {active.map((h) => (
            <HabitCard key={h.id} h={h} idx={idx} stats={statsMap.get(h.id)!} today={today} days={days} onOpen={() => setDetailId(h.id)} />
          ))}
        </div>
      )}

      {archived.length > 0 && (
        <div className="mt-6">
          <button onClick={() => setShowArchived((v) => !v)} className="flex items-center gap-1.5 text-sm font-semibold text-muted-fg hover:text-fg">
            <Archive className="size-4" /> Đã lưu trữ ({archived.length})
            <ChevronDown className={cn("size-4 transition", showArchived && "rotate-180")} />
          </button>
          {showArchived && (
            <Card className="mt-2">
              <CardHeader title="Thói quen đã lưu trữ" />
              <ul className="divide-y divide-border px-5 pb-3">
                {archived.map((h) => (
                  <li key={h.id} className="flex items-center justify-between py-2.5">
                    <span className="flex items-center gap-2">
                      <span>{h.icon}</span> {h.title}
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => setDialog({ habit: h })}>
                      Mở
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      <HabitDialog open={!!dialog} onClose={() => setDialog(null)} habit={dialog?.habit} initial={dialog?.initial} />
      {detail && (
        <HabitDetail
          h={detail}
          onClose={() => setDetailId(null)}
          onEdit={() => {
            setDetailId(null);
            setDialog({ habit: detail });
          }}
        />
      )}
    </div>
  );
}
