"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, BarChart3, CheckSquare, ChevronLeft, ChevronRight, Clock, Flame, Gauge, Grid3x3, ListChecks, PieChart as PieIcon, Repeat, Sprout, Sun, Target, Timer, TrendingUp, TriangleAlert } from "lucide-react";
import type { GoalLevel } from "@/lib/types";
import { useStore } from "@/store/store";
import { Card, CardHeader, EmptyState, Input, PageHeader, Progress, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { bucketize, daysBetween, delta, eachDay, periodStats, previousRange, type Range } from "@/lib/analytics";
import { doneOn, indexLogs, isScheduled } from "@/lib/habits";
import { addDaysKey, capitalize, cn, fmt, formatHoursShort, formatMinutes, parseDay, periodEnd, periodLabel, periodShift, periodStartOf } from "@/lib/utils";
import { heatmapWeeks } from "@/lib/habits";
import { CATEGORY_COLORS, OTHER_COLOR } from "@/components/analytics/charts";

const loading = () => <div className="h-60 animate-pulse rounded-[12px] bg-card-muted" />;
const TimeBars = dynamic(() => import("@/components/analytics/charts").then((m) => m.TimeBars), { ssr: false, loading });
const TrendLines = dynamic(() => import("@/components/analytics/charts").then((m) => m.TrendLines), { ssr: false, loading });
const Donut = dynamic(() => import("@/components/analytics/charts").then((m) => m.Donut), { ssr: false, loading: () => <div className="size-52 animate-pulse rounded-full bg-card-muted" /> });

type Preset = "day" | "week" | "month" | "quarter" | "year" | "custom";
const TONE = { green: "#2F9E5B", orange: "#FF7036", teal: "#1F9C96", amber: "#E0A100", purple: "#9B59D0", blue: "#2B6CD8" };

function DeltaTag({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null) return <span className="text-xs font-semibold text-[#1F8A4C]">Mới</span>;
  if (Math.abs(value) < 0.005) return <span className="text-xs text-muted-fg">Không đổi</span>;
  const good = invert ? value < 0 : value > 0;
  const Icon = value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-semibold", good ? "text-[#1F8A4C] dark:text-accent" : "text-[#C2410C] dark:text-[#FF9566]")}>
      <Icon className="size-3.5" />
      {Math.round(Math.abs(value) * 100)}%
    </span>
  );
}

function Kpi({ icon, tone, label, value, sub, d, invert }: { icon: React.ReactNode; tone: string; label: string; value: string; sub?: string; d?: number | null; invert?: boolean }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="flex size-10 items-center justify-center rounded-[12px] [&_svg]:size-5" style={{ background: `color-mix(in srgb, ${tone} 15%, transparent)`, color: tone }}>
          {icon}
        </span>
        {d !== undefined && <DeltaTag value={d} invert={invert} />}
      </div>
      <p className="tabular mt-3 text-2xl font-extrabold tracking-tight">{value}</p>
      <p className="text-sm font-medium text-muted-fg">{label}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-fg">{sub}</p>}
    </Card>
  );
}

export default function AnalyticsPage() {
  const { data, today, tz, derived } = useStore();
  const ws = data.profile.weekStartsOn;
  const [preset, setPreset] = useState<Preset>("week");
  const [anchor, setAnchor] = useState(today);
  const [custom, setCustom] = useState<Range>({ from: addDaysKey(today, -29), to: today });

  const range: Range = useMemo(() => {
    if (preset === "custom") return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
    const start = periodStartOf(preset as GoalLevel, parseDay(anchor), ws);
    return { from: start, to: periodEnd(preset as GoalLevel, start) };
  }, [preset, anchor, custom, ws]);
  const prev = previousRange(range);

  const cur = useMemo(() => periodStats(data, range, today, tz, derived.progress), [data, range, today, tz, derived.progress]);
  const old = useMemo(() => periodStats(data, prev, today, tz, derived.progress), [data, prev.from, prev.to, today, tz, derived.progress]); // eslint-disable-line react-hooks/exhaustive-deps

  const shift = (n: number) => {
    if (preset === "custom") return;
    setAnchor(periodShift(preset as GoalLevel, periodStartOf(preset as GoalLevel, parseDay(anchor), ws), n));
  };
  const label =
    preset === "custom"
      ? `${fmt(range.from, "dd/MM/yyyy")} – ${fmt(range.to, "dd/MM/yyyy")}`
      : preset === "quarter"
        ? `Quý ${Math.floor(parseDay(range.from).getMonth() / 3) + 1}/${range.from.slice(0, 4)}`
        : periodLabel(preset as GoalLevel, range.from);
  const isCurrent = range.from <= today && range.to >= today;

  // ----- Biểu đồ thời gian -----
  const buckets = bucketize(cur.byDay, range, ws);
  const barRows = buckets.rows.map((b) => ({
    label: buckets.unit === "day" ? (daysBetween(range.from, range.to) <= 7 ? capitalize(fmt(b.key, "EEEEEE")) : fmt(b.key, "dd/MM")) : buckets.unit === "week" ? fmt(b.key, "dd/MM") : `T${Number(b.key.slice(5, 7))}`,
    title: buckets.unit === "day" ? capitalize(fmt(b.key, "EEEE, dd/MM/yyyy")) : buckets.unit === "week" ? `Tuần từ ${fmt(b.key, "dd/MM/yyyy")}` : capitalize(fmt(b.key, "LLLL yyyy")),
    minutes: b.minutes,
    highlight: buckets.unit === "day" && b.key === today,
  }));

  // ----- Xu hướng lũy kế so với kỳ trước -----
  const curDays = eachDay(range);
  const prevDays = eachDay(prev);
  const cumC: number[] = [];
  const cumP: number[] = [];
  curDays.forEach((d, i) => cumC.push((cumC[i - 1] ?? 0) + (cur.byDay.get(d) ?? 0)));
  prevDays.forEach((d, i) => cumP.push((cumP[i - 1] ?? 0) + (old.byDay.get(d) ?? 0)));
  const trendRows = curDays.map((d, i) => {
    const pd = prevDays[i];
    const accC = cumC[i];
    const accP = cumP[i] ?? 0;
    return {
      label: curDays.length <= 7 ? capitalize(fmt(d, "EEEEEE")) : fmt(d, "dd/MM"),
      title: capitalize(fmt(d, "EEEE, dd/MM")),
      prevTitle: pd ? fmt(pd, "dd/MM") : "",
      current: d <= today ? Math.round(accC / 60) : null,
      previous: pd ? Math.round(accP / 60) : null,
    };
  });

  // ----- Phân bổ theo môn học -----
  const top = cur.bySubject.slice(0, CATEGORY_COLORS.length);
  const rest = cur.bySubject.slice(CATEGORY_COLORS.length).reduce((a, s) => a + s.seconds, 0);
  const subjectRows = [
    ...top.map((s, i) => ({ name: s.name, minutes: Math.round(s.seconds / 60), color: s.name === "Chưa phân loại" ? OTHER_COLOR : CATEGORY_COLORS[i] })),
    ...(rest ? [{ name: "Khác", minutes: Math.round(rest / 60), color: OTHER_COLOR }] : []),
  ].filter((r) => r.minutes > 0);
  const subjectTotal = subjectRows.reduce((a, r) => a + r.minutes, 0);

  // ----- Khung giờ -----
  const bestHour = cur.byHour.reduce((best, v, h) => (v > cur.byHour[best] ? h : best), 0);
  const hourRows = cur.byHour.map((m, h) => ({ label: `${h}h`, title: `${h}:00 – ${h + 1}:00`, minutes: Math.round(m), highlight: m > 0 && h === bestHour }));
  const hasHours = cur.byHour.some((m) => m > 0);
  const hourBand = (h: number) => (h < 5 ? "đêm khuya" : h < 11 ? "buổi sáng" : h < 13 ? "buổi trưa" : h < 18 ? "buổi chiều" : "buổi tối");

  // ----- Heatmap 1 năm -----
  const heatEnd = range.to < today ? range.to : today;
  const weeks = heatmapWeeks(heatEnd, 53, ws);
  const allByDay = derived.focusByDay;
  const level = (sec: number) => (sec <= 0 ? 0 : sec < 25 * 60 ? 1 : sec < 60 * 60 ? 2 : sec < 120 * 60 ? 3 : 4);
  const HEAT = ["var(--card-muted)", "#B7E4C0", "#6CC489", "#2F9E5B", "#14663A"];
  const heatTotal = weeks.flat().filter((d) => d <= heatEnd).reduce((a, d) => a + (allByDay.get(d) ?? 0), 0);
  const monthMarks = weeks.map((col, i) => {
    const first = col.find((d) => d.endsWith("-01")) ?? (i === 0 ? col[0] : null);
    return first ? `T${Number(first.slice(5, 7))}` : "";
  });

  // ----- Thói quen trong kỳ -----
  const idx = useMemo(() => indexLogs(data.habitLogs), [data.habitLogs]);
  const habitRows = data.habits
    .filter((h) => !h.archived)
    .map((h) => {
      let sched = 0;
      let done = 0;
      for (const d of curDays) {
        if (d > today || !isScheduled(h, d)) continue;
        if (h.frequency === "weekly") {
          if (doneOn(idx, h, d)) done++;
          continue;
        }
        if (d === today && !doneOn(idx, h, d)) continue;
        sched++;
        if (doneOn(idx, h, d)) done++;
      }
      if (h.frequency === "weekly") {
        const elapsed = curDays.filter((d) => d <= today && d >= h.startDate).length;
        sched = Math.max(1, Math.round((elapsed / 7) * h.timesPerWeek));
      }
      return { h, rate: sched ? Math.min(1, done / sched) : 0, done, sched };
    });

  const empty = data.focusSessions.length === 0 && data.tasks.length === 0 && data.goals.length === 0;

  return (
    <div className="space-y-5">
      <PageHeader title="Thống kê" description="Theo dõi thời gian học, nhiệm vụ và mục tiêu. So sánh với kỳ trước để thấy mình tiến bộ thế nào." />

      <Card className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented<Preset>
          value={preset}
          onChange={(v) => {
            setPreset(v);
            setAnchor(today);
          }}
          options={[
            { value: "day", label: "Ngày" },
            { value: "week", label: "Tuần" },
            { value: "month", label: "Tháng" },
            { value: "quarter", label: "Quý" },
            { value: "year", label: "Năm" },
            { value: "custom", label: "Tùy chọn" },
          ]}
          className="flex-wrap"
        />
        {preset === "custom" ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Input type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} className="h-9 w-auto" aria-label="Từ ngày" />
            <span className="text-muted-fg">đến</span>
            <Input type="date" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} className="h-9 w-auto" aria-label="Đến ngày" />
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" aria-label="Kỳ trước" onClick={() => shift(-1)}>
              <ChevronLeft />
            </Button>
            <span className="min-w-48 text-center font-bold">{label}</span>
            <Button variant="ghost" size="icon-sm" aria-label="Kỳ sau" onClick={() => shift(1)} disabled={range.to >= today}>
              <ChevronRight />
            </Button>
            {!isCurrent && (
              <Button variant="outline" size="sm" onClick={() => setAnchor(today)}>
                Hiện tại
              </Button>
            )}
          </div>
        )}
      </Card>

      {empty ? (
        <Card>
          <EmptyState icon={<BarChart3 />} title="Chưa có dữ liệu để thống kê" description="Hoàn thành một phiên tập trung hoặc một nhiệm vụ, số liệu sẽ xuất hiện ở đây." className="py-16" />
        </Card>
      ) : (
        <>
          <p className="-mt-1 text-sm text-muted-fg">
            So sánh với kỳ trước: {fmt(prev.from, "dd/MM/yyyy")} – {fmt(prev.to, "dd/MM/yyyy")}
          </p>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi icon={<Clock />} tone={TONE.green} label="Tổng thời gian học" value={formatHoursShort(cur.focusSeconds / 60)} sub={`${cur.activeDays}/${cur.elapsedDays} ngày có học`} d={delta(cur.focusSeconds, old.focusSeconds)} />
            <Kpi icon={<Gauge />} tone={TONE.teal} label="Trung bình mỗi ngày" value={formatMinutes(cur.avgPerDayMin)} sub={`Mục tiêu ${data.profile.dailyGoalMinutes} phút/ngày`} d={delta(cur.avgPerDayMin, old.avgPerDayMin)} />
            <Kpi icon={<Timer />} tone={TONE.orange} label="Phiên Pomodoro hoàn thành" value={String(cur.pomodoros)} sub={`${cur.sessions} phiên tập trung`} d={delta(cur.pomodoros, old.pomodoros)} />
            <Kpi icon={<Sprout />} tone={TONE.green} label="Cây đã trồng" value={String(cur.trees)} sub={`Tổng cộng ${derived.treeCount} cây`} d={delta(cur.trees, old.trees)} />
            <Kpi icon={<Flame />} tone={TONE.orange} label="Chuỗi học hiện tại" value={`${derived.streak.current} ngày`} sub={`Dài nhất ${derived.streak.longest} ngày`} />
            <Kpi icon={<CheckSquare />} tone={TONE.blue} label="Nhiệm vụ hoàn thành" value={`${cur.tasksDone}/${cur.tasksTotal}`} sub={`Tỷ lệ ${Math.round(cur.completionRate * 100)}%`} d={delta(cur.completionRate, old.completionRate)} />
            <Kpi icon={<TriangleAlert />} tone="#C2410C" label="Nhiệm vụ quá hạn" value={String(cur.tasksOverdue)} sub="Chưa xong và đã qua deadline" d={delta(cur.tasksOverdue, old.tasksOverdue)} invert />
            <Kpi icon={<Target />} tone={TONE.amber} label="Tiến độ mục tiêu" value={`${Math.round(cur.goalProgress * 100)}%`} sub={`${cur.goalsDone}/${cur.goalsTotal} mục tiêu đã đạt`} d={delta(cur.goalProgress, old.goalProgress)} />
          </section>

          <section className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader icon={<BarChart3 />} tone={TONE.green} title="Thời gian học tập" subtitle={`Theo ${buckets.unit === "day" ? "ngày" : buckets.unit === "week" ? "tuần" : "tháng"} · tổng ${formatMinutes(cur.focusSeconds / 60)}`} />
              <div className="px-3 pb-4">
                <TimeBars rows={barRows} />
              </div>
            </Card>
            <Card>
              <CardHeader icon={<TrendingUp />} tone={TONE.teal} title="Xu hướng học tập" subtitle="Thời gian lũy kế, kỳ này so với kỳ trước" />
              <div className="px-3 pb-3">{curDays.length > 1 ? <TrendLines rows={trendRows} /> : <p className="px-2 pb-6 text-sm text-muted-fg">Chọn kỳ dài hơn một ngày để xem xu hướng.</p>}</div>
            </Card>
          </section>

          <section className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader icon={<PieIcon />} tone={TONE.purple} title="Phân bổ thời gian" subtitle="Theo môn học / dự án đã chọn khi tập trung" />
              {subjectRows.length ? (
                <div className="flex flex-col items-center gap-5 px-5 pb-5 sm:flex-row">
                  <Donut rows={subjectRows} />
                  <ul className="w-full flex-1 space-y-2">
                    {subjectRows.map((r) => (
                      <li key={r.name} className="flex items-center gap-2.5 text-sm">
                        <span className="size-3 shrink-0 rounded-[4px]" style={{ background: r.color }} />
                        <span className="flex-1 truncate">{r.name}</span>
                        <span className="tabular font-semibold">{formatMinutes(r.minutes)}</span>
                        <span className="tabular w-10 text-right text-muted-fg">{Math.round((r.minutes / subjectTotal) * 100)}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="px-5 pb-6 text-sm text-muted-fg">Chưa có phiên tập trung trong kỳ này.</p>
              )}
            </Card>
            <Card>
              <CardHeader
                icon={<Sun />}
                tone={TONE.amber}
                title="Khung giờ tập trung"
                subtitle={hasHours ? `Hiệu quả nhất: ${bestHour}:00 – ${bestHour + 1}:00 (${hourBand(bestHour)})` : "Chưa có dữ liệu trong kỳ này"}
              />
              <div className="px-3 pb-4">{hasHours ? <TimeBars rows={hourRows} height={220} /> : <p className="px-2 pb-6 text-sm text-muted-fg">Bắt đầu một phiên tập trung để Planmi tìm ra giờ vàng của bạn.</p>}</div>
            </Card>
          </section>

          <Card>
            <CardHeader icon={<Grid3x3 />} tone={TONE.green} title="Lịch nhiệt học tập" subtitle={`12 tháng đến ${fmt(heatEnd, "dd/MM/yyyy")} · ${formatHoursShort(heatTotal / 60)} tập trung`} />
            <div className="overflow-x-auto px-5 pb-5">
              <div className="inline-flex flex-col gap-1">
                <div className="flex gap-[3px] pl-7 text-[10px] text-muted-fg">
                  {monthMarks.map((m, i) => (
                    <span key={i} className="w-[13px] overflow-visible whitespace-nowrap">
                      {m}
                    </span>
                  ))}
                </div>
                <div className="flex gap-[3px]">
                  <div className="mr-1 flex w-6 flex-col gap-[3px] text-[10px] text-muted-fg">
                    {Array.from({ length: 7 }, (_, i) => (
                      <span key={i} className="h-[13px] leading-[13px]">
                        {i % 2 === 1 ? ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][(i + ws) % 7] : ""}
                      </span>
                    ))}
                  </div>
                  {weeks.map((col) => (
                    <div key={col[0]} className="flex flex-col gap-[3px]">
                      {col.map((d) => {
                        const sec = allByDay.get(d) ?? 0;
                        const future = d > heatEnd;
                        return (
                          <span
                            key={d}
                            title={`${capitalize(fmt(d, "EEEE dd/MM/yyyy"))}: ${sec ? formatMinutes(sec / 60) : "chưa học"}`}
                            className={cn("size-[13px] rounded-[3px]", future && "opacity-0", d >= range.from && d <= range.to && "ring-1 ring-fg/25")}
                            style={{ background: HEAT[level(sec)] }}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-end gap-1.5 text-xs text-muted-fg">
                  Ít
                  {HEAT.map((c, i) => (
                    <span key={i} className="size-[13px] rounded-[3px]" style={{ background: c }} title={["Không học", "Dưới 25 phút", "25–60 phút", "1–2 giờ", "Trên 2 giờ"][i]} />
                  ))}
                  Nhiều
                </div>
              </div>
            </div>
          </Card>

          <section className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader icon={<ListChecks />} tone={TONE.blue} title="Thời gian theo nhiệm vụ" subtitle="Những việc bạn dành nhiều thời gian nhất" />
              <div className="space-y-3 px-5 pb-5">
                {cur.byTask.length ? (
                  cur.byTask.slice(0, 6).map((t) => (
                    <div key={t.id}>
                      <div className="mb-1 flex justify-between gap-3 text-sm">
                        <span className="truncate">{t.name}</span>
                        <span className="tabular shrink-0 font-semibold">{formatMinutes(t.seconds / 60)}</span>
                      </div>
                      <Progress value={t.seconds / cur.byTask[0].seconds} color={TONE.blue} />
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-fg">Chọn nhiệm vụ trước khi bắt đầu tập trung để thấy thống kê theo từng việc.</p>
                )}
              </div>
            </Card>
            <Card>
              <CardHeader icon={<Repeat />} tone={TONE.purple} title="Duy trì thói quen" subtitle="Tỷ lệ hoàn thành trong kỳ" />
              <div className="space-y-3 px-5 pb-5">
                {habitRows.length ? (
                  habitRows.map(({ h, rate, done, sched }) => (
                    <div key={h.id}>
                      <div className="mb-1 flex justify-between gap-3 text-sm">
                        <span className="truncate">
                          {h.icon} {h.title}
                        </span>
                        <span className="tabular shrink-0 text-muted-fg">
                          {done}/{sched} · <b className="text-fg">{Math.round(rate * 100)}%</b>
                        </span>
                      </div>
                      <Progress value={rate} color={h.color} />
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-fg">Chưa có thói quen nào. Tạo thói quen trong mục Thói quen nhé.</p>
                )}
              </div>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
