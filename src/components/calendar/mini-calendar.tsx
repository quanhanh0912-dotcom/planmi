"use client";

import { useMemo, useState } from "react";
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { capitalize, cn, fmt, parseDay, toDayKey } from "@/lib/utils";
import { expandEvents } from "@/lib/logic";
import { useStore } from "@/store/store";
import { Button } from "@/components/ui/button";

export function MiniCalendar({ onSelect, selected }: { onSelect?: (day: string) => void; selected?: string }) {
  const { data, today } = useStore();
  const ws = data.profile.weekStartsOn;
  const [month, setMonth] = useState(() => startOfMonth(parseDay(today)));

  const days = useMemo(
    () => eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: ws }), end: endOfWeek(endOfMonth(month), { weekStartsOn: ws }) }),
    [month, ws],
  );

  const marks = useMemo(() => {
    const m = new Map<string, Set<string>>();
    const add = (d: string, color: string) => {
      const s = m.get(d) ?? new Set();
      s.add(color);
      m.set(d, s);
    };
    for (const o of expandEvents(data.events, days[0], new Date(days[days.length - 1].getTime() + 86400000))) add(toDayKey(o.start), o.event.color);
    for (const t of data.tasks) if (t.dueDate && t.status !== "done") add(t.dueDate, t.priority === "high" ? "#C0574B" : "#C98A2B");
    for (const g of data.goals) if (g.dueDate && !g.done && (g.level === "month" || g.level === "quarter" || g.level === "year")) add(g.dueDate, "#789B85");
    return m;
  }, [data, days]);

  const weekdays = days.slice(0, 7).map((d) => fmt(d, "EEEEEE"));

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-semibold">{capitalize(fmt(month, "LLLL yyyy"))}</p>
        <div className="flex">
          <Button variant="ghost" size="icon-sm" onClick={() => setMonth(addMonths(month, -1))} aria-label="Tháng trước">
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => setMonth(addMonths(month, 1))} aria-label="Tháng sau">
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] text-muted-fg">
        {weekdays.map((w, i) => (
          <span key={i} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {days.map((d) => {
          const key = toDayKey(d);
          const out = d.getMonth() !== month.getMonth();
          const dots = [...(marks.get(key) ?? [])].slice(0, 3);
          return (
            <button
              key={key}
              onClick={() => onSelect?.(key)}
              className={cn(
                "tabular mx-auto flex size-9 flex-col items-center justify-center rounded-[10px] text-xs transition-colors hover:bg-card-muted",
                out && "text-muted-fg/50",
                key === today && "bg-primary-strong font-semibold text-white hover:bg-primary-strong dark:text-primary-fg",
                selected === key && key !== today && "ring-2 ring-primary",
              )}
            >
              {d.getDate()}
              <span className="flex h-1.5 gap-0.5">
                {dots.map((c) => (
                  <span key={c} className="size-1 rounded-full" style={{ background: key === today ? "currentColor" : c }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
