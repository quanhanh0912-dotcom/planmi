"use client";

import { useMemo, useState } from "react";
import { CalendarCheck2, Flame, Trophy } from "lucide-react";
import { useStore } from "@/store/store";
import { Card, CardHeader } from "@/components/ui/primitives";
import { STREAK_MIN_SECONDS } from "@/lib/logic";
import { addDaysKey, capitalize, cn, fmt, parseDay } from "@/lib/utils";

const WEEKS = 20;

// Thang màu tuần tự một sắc độ (xanh lá), nhạt → đậm; chế độ tối có bậc riêng
const LEVELS = [
  { label: "Chưa học", cls: "bg-[#E6ECE7] dark:bg-[#1A3A2A]" },
  { label: "Dưới 10 phút (chưa tính chuỗi)", cls: "bg-[#CDEBD1] dark:bg-[#24553A]" },
  { label: "10–29 phút", cls: "bg-[#93D3A0] dark:bg-[#2F7A4C]" },
  { label: "30–59 phút", cls: "bg-[#52B26C] dark:bg-[#3FA163]" },
  { label: "60–119 phút", cls: "bg-[#2A8A4A] dark:bg-[#62C783]" },
  { label: "Từ 120 phút", cls: "bg-[#155C33] dark:bg-[#9BE6B0]" },
];

function level(sec: number) {
  if (sec <= 0) return 0;
  if (sec < STREAK_MIN_SECONDS) return 1;
  const m = sec / 60;
  if (m < 30) return 2;
  if (m < 60) return 3;
  if (m < 120) return 4;
  return 5;
}

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export function StreakOverview() {
  const { derived, today, data } = useStore();
  const [hover, setHover] = useState<string | null>(null);
  const ws = data.profile.weekStartsOn;
  const byDay = derived.focusByDay;
  const s = derived.streak;

  const { weeks, monthLabels } = useMemo(() => {
    const dow = (parseDay(today).getDay() - ws + 7) % 7;
    const start = addDaysKey(today, -dow - (WEEKS - 1) * 7);
    const cols: string[][] = [];
    const labels: { col: number; text: string }[] = [];
    let lastMonth = "";
    for (let w = 0; w < WEEKS; w++) {
      const col: string[] = [];
      for (let d = 0; d < 7; d++) col.push(addDaysKey(start, w * 7 + d));
      cols.push(col);
      const m = col[0].slice(0, 7);
      if (m !== lastMonth) {
        labels.push({ col: w, text: `Th${Number(m.slice(5))}` });
        lastMonth = m;
      }
    }
    return { weeks: cols, monthLabels: labels };
  }, [today, ws]);

  const monthPrefix = today.slice(0, 7);
  const daysThisMonth = Number(today.slice(8));
  const activeThisMonth = [...byDay.entries()].filter(([d, sec]) => d.startsWith(monthPrefix) && d <= today && sec >= STREAK_MIN_SECONDS).length;
  const totalActive = [...byDay.values()].filter((sec) => sec >= STREAK_MIN_SECONDS).length;
  const todaySec = byDay.get(today) ?? 0;
  const needMin = Math.max(0, Math.ceil((STREAK_MIN_SECONDS - todaySec) / 60));
  const hoverSec = hover ? (byDay.get(hover) ?? 0) : 0;

  return (
    <Card>
      <CardHeader
        title="Tổng quan chuỗi ngày học"
        icon={<Flame />}
        tone="#FF7036"
        subtitle={`Một ngày được tính khi bạn tập trung từ ${STREAK_MIN_SECONDS / 60} phút`}
      />
      <div className="grid gap-5 px-5 pb-5 lg:grid-cols-[260px_minmax(0,1fr)] [&>*]:min-w-0">
        <div className="grid grid-cols-2 gap-3 self-start">
          <div className="col-span-2 rounded-2xl bg-[#FFF1E8] p-4 dark:bg-[#3A2418]">
            <p className="text-sm font-semibold text-[#B4471C] dark:text-[#FFB08A]">Chuỗi hiện tại</p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="text-4xl font-extrabold">{s.current}</span>
              <span className="text-base font-semibold">ngày</span>
            </p>
            <p className="mt-1 text-sm text-muted-fg">
              {s.activeToday ? "Hôm nay đã giữ chuỗi ✅" : `Học thêm ${needMin} phút để giữ chuỗi hôm nay`}
            </p>
          </div>
          <Stat icon={<Trophy />} label="Dài nhất" value={`${s.longest} ngày`} />
          <Stat icon={<CalendarCheck2 />} label="Tháng này" value={`${activeThisMonth}/${daysThisMonth} ngày`} />
          <Stat icon={<Flame />} label="Tổng ngày học" value={`${totalActive} ngày`} className="col-span-2" />
        </div>

        <div className="min-w-0">
          <p className="mb-2 h-5 text-sm text-muted-fg" aria-live="polite">
            {hover ? (
              <>
                <b className="text-fg">{capitalize(fmt(hover, "EEEE, dd/MM"))}</b> · {hoverSec ? `${Math.round(hoverSec / 60)} phút tập trung` : "Không học"}
              </>
            ) : (
              `${WEEKS} tuần gần nhất · rê chuột vào một ô để xem chi tiết`
            )}
          </p>
          <div className="overflow-x-auto pb-1">
            <div className="inline-grid min-w-full gap-[3px]" style={{ gridTemplateColumns: `28px repeat(${WEEKS}, minmax(14px, 1fr))` }}>
              <span />
              {weeks.map((_, w) => (
                <span key={w} className="h-4 text-[11px] leading-4 whitespace-nowrap text-muted-fg">
                  {monthLabels.find((m) => m.col === w)?.text ?? ""}
                </span>
              ))}
              {Array.from({ length: 7 }, (_, row) => (
                <Row key={row} row={row} ws={ws} weeks={weeks} today={today} byDay={byDay} onHover={setHover} />
              ))}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-fg">
            <span>Ít</span>
            {LEVELS.map((l) => (
              <span key={l.label} className="flex items-center gap-1.5">
                <span className={cn("size-3 rounded-[3px]", l.cls)} />
                <span className="hidden sm:inline">{l.label}</span>
              </span>
            ))}
            <span>Nhiều</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

function Row({ row, ws, weeks, today, byDay, onHover }: { row: number; ws: number; weeks: string[][]; today: string; byDay: Map<string, number>; onHover: (d: string | null) => void }) {
  return (
    <>
      <span className="pr-1 text-right text-[11px] leading-[14px] text-muted-fg">{row % 2 === 0 ? WEEKDAY[(row + ws) % 7] : ""}</span>
      {weeks.map((col) => {
        const d = col[row];
        if (d > today) return <span key={d} className="aspect-square" />;
        const sec = byDay.get(d) ?? 0;
        return (
          <span
            key={d}
            role="img"
            aria-label={`${fmt(d, "dd/MM")}: ${Math.round(sec / 60)} phút`}
            title={`${fmt(d, "dd/MM")}: ${Math.round(sec / 60)} phút`}
            onMouseEnter={() => onHover(d)}
            onMouseLeave={() => onHover(null)}
            className={cn("aspect-square rounded-[3px] transition-shadow hover:ring-2 hover:ring-fg/40", LEVELS[level(sec)].cls, d === today && "ring-2 ring-[#FF7036]")}
          />
        );
      })}
    </>
  );
}

function Stat({ icon, label, value, className }: { icon: React.ReactNode; label: string; value: string; className?: string }) {
  return (
    <div className={cn("rounded-2xl bg-card-muted p-3.5", className)}>
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-fg [&_svg]:size-3.5">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-lg font-extrabold">{value}</p>
    </div>
  );
}
