"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarPlus, CheckSquare, NotebookPen, Plus } from "lucide-react";
import type { CalendarRef, EventDropInfo, EventResizeDoneInfo } from "@fullcalendar/react";
import type { DayNote, Task } from "@/lib/types";
import { useStore } from "@/store/store";
import { useQuickCreate } from "@/components/layout/quick-create";
import { Card, CardHeader, Checkbox, Field, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EVENT_TYPE_COLOR, EVENT_TYPE_LABEL } from "@/components/calendar/event-dialog";
import { expandEvents } from "@/lib/logic";
import { addDaysKey, capitalize, cn, fmt, LEVEL_LABEL, nowISO, parseDay, toDayKey } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

const PmCalendar = dynamic(() => import("@/components/calendar/fc"), { ssr: false, loading: () => <p className="p-6 text-sm text-muted-fg">Đang tải lịch…</p> });

type Show = { events: boolean; tasks: boolean; goals: boolean };

function DayNoteBox({ date }: { date: string }) {
  const { data, upsert, remove } = useStore();
  const note = data.dayNotes.find((n) => n.date === date);
  const [text, setText] = useState(note?.text ?? "");
  const [saved, setSaved] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText(data.dayNotes.find((n) => n.date === date)?.text ?? "");
    setSaved(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <p className="text-xs font-medium text-muted-fg">Ghi chú cho ngày này</p>
        <span className="text-[11px] text-muted-fg">{saved ? "Đã lưu" : "Đang lưu…"}</span>
      </div>
      <Textarea
        value={text}
        placeholder="Viết gì đó cho ngày này…"
        className="min-h-24"
        onChange={(e) => {
          const v = e.target.value;
          setText(v);
          setSaved(false);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            if (!v.trim()) {
              if (note) remove("dayNotes", date);
            } else {
              const n: DayNote = { id: date, date, text: v, updatedAt: nowISO() };
              upsert("dayNotes", n);
            }
            setSaved(true);
          }, 600);
        }}
      />
    </div>
  );
}

export default function CalendarPage() {
  const { data, today, upsert } = useStore();
  const { openEvent, openTask, openGoal } = useQuickCreate();
  const toast = useToast();
  const calRef = useRef<CalendarRef>(null);
  const [range, setRange] = useState<{ start: Date; end: Date }>(() => {
    const s = parseDay(today);
    return { start: new Date(s.getTime() - 40 * 86400000), end: new Date(s.getTime() + 40 * 86400000) };
  });
  const [selected, setSelected] = useState(today);
  const [show, setShow] = useState<Show>({ events: true, tasks: true, goals: true });
  const [pending, setPending] = useState<{ start: Date; end: Date; allDay: boolean } | null>(null);
  const [pickTask, setPickTask] = useState("");
  const [initialDate] = useState(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("date") : null) ?? today);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initialDate) setSelected(initialDate);
  }, [initialDate]);

  const fcEvents = useMemo(() => {
    const out: Record<string, unknown>[] = [];
    if (show.events) {
      for (const o of expandEvents(data.events, range.start, range.end)) {
        const allDay = o.event.allDay;
        out.push({
          id: `ev:${o.event.id}:${o.index}`,
          title: o.event.title,
          start: allDay ? toDayKey(o.start) : o.start,
          end: allDay ? addDaysKey(toDayKey(o.end), 1) : o.end,
          allDay,
          color: o.event.color,
          extendedProps: { kind: "event", id: o.event.id, index: o.index },
        });
      }
    }
    if (show.tasks) {
      for (const t of data.tasks) {
        const done = t.status === "done";
        if (t.scheduledStart && t.scheduledEnd) {
          out.push({
            id: `tb:${t.id}`,
            title: `${done ? "✓ " : ""}${t.title}`,
            start: t.scheduledStart,
            end: t.scheduledEnd,
            color: done ? "#9DB3A6" : t.color,
            classNames: ["pm-task-block"],
            extendedProps: { kind: "block", id: t.id },
          });
        } else if (t.dueDate) {
          out.push({
            id: `td:${t.id}`,
            title: `${done ? "✓" : "☐"} ${t.title}`,
            start: t.dueDate,
            allDay: true,
            color: done ? "#9DB3A6" : t.color,
            extendedProps: { kind: "due", id: t.id },
          });
        }
      }
    }
    if (show.goals) {
      for (const g of data.goals) {
        if (!g.dueDate) continue;
        out.push({
          id: `gl:${g.id}`,
          title: `🎯 ${g.title}`,
          start: g.dueDate,
          allDay: true,
          color: g.done ? "#9DB3A6" : g.color,
          extendedProps: { kind: "goal", id: g.id },
        });
      }
    }
    return out;
  }, [data.events, data.tasks, data.goals, range, show]);

  const handleChange = (info: EventDropInfo | EventResizeDoneInfo) => {
    const { kind, id } = info.event.extendedProps as { kind: string; id: string };
    const s = info.event.start;
    const e = info.event.end;
    if (!s) return info.revert();
    if (kind === "event") {
      const ev = data.events.find((x) => x.id === id);
      if (!ev) return info.revert();
      const old = info.oldEvent;
      const ds = s.getTime() - (old.start?.getTime() ?? s.getTime());
      const de = (e ?? s).getTime() - (old.end ?? old.start ?? s).getTime();
      const allDay = info.event.allDay;
      if (allDay !== ev.allDay) {
        const start = allDay ? new Date(toDayKey(s) + "T00:00") : s;
        const end = allDay ? start : new Date(s.getTime() + 60 * 60000);
        upsert("events", { ...ev, allDay, start: start.toISOString(), end: end.toISOString() });
      } else {
        // sự kiện lặp: dời toàn bộ chuỗi theo cùng khoảng lệch
        upsert("events", {
          ...ev,
          start: new Date(new Date(ev.start).getTime() + ds).toISOString(),
          end: new Date(new Date(ev.end).getTime() + de).toISOString(),
        });
      }
      if (ev.recurrence !== "none") toast({ kind: "info", title: "Đã dời toàn bộ chuỗi sự kiện lặp lại" });
    } else if (kind === "block" || kind === "due") {
      const t = data.tasks.find((x) => x.id === id);
      if (!t) return info.revert();
      if (info.event.allDay) {
        upsert("tasks", { ...t, dueDate: toDayKey(s), scheduledStart: null, scheduledEnd: null });
      } else {
        const dur = t.estimateMinutes || 60;
        upsert("tasks", {
          ...t,
          scheduledStart: s.toISOString(),
          scheduledEnd: (e ?? new Date(s.getTime() + dur * 60000)).toISOString(),
          dueDate: t.dueDate && t.dueDate < toDayKey(s) ? toDayKey(s) : t.dueDate,
        });
      }
    } else if (kind === "goal") {
      const g = data.goals.find((x) => x.id === id);
      if (!g) return info.revert();
      upsert("goals", { ...g, dueDate: toDayKey(s) });
    }
  };

  const unscheduled = useMemo(() => data.tasks.filter((t) => t.status !== "done" && !t.scheduledStart), [data.tasks]);

  const dayAgenda = useMemo(() => {
    const s = parseDay(selected);
    const e = new Date(s.getTime() + 86400000 - 1);
    const evs = expandEvents(data.events, s, e).map((o) => ({
      key: `e${o.event.id}${o.index}`,
      title: o.event.title,
      time: o.event.allDay ? "Cả ngày" : fmt(o.start, "HH:mm"),
      color: o.event.color,
      sub: EVENT_TYPE_LABEL[o.event.type],
      open: () => openEvent({ event: o.event }),
    }));
    const ts = data.tasks
      .filter((t) => t.dueDate === selected || (t.scheduledStart && toDayKey(new Date(t.scheduledStart)) === selected))
      .map((t) => ({
        key: `t${t.id}`,
        title: t.title,
        time: t.scheduledStart ? fmt(t.scheduledStart, "HH:mm") : "Deadline",
        color: t.color,
        sub: t.status === "done" ? "Nhiệm vụ · đã xong" : "Nhiệm vụ",
        open: () => openTask({ task: t }),
      }));
    const gs = data.goals
      .filter((g) => g.dueDate === selected)
      .map((g) => ({ key: `g${g.id}`, title: g.title, time: "Hạn", color: g.color, sub: `Mục tiêu ${LEVEL_LABEL[g.level].toLowerCase()}`, open: () => openGoal({ goal: g }) }));
    return [...evs, ...ts, ...gs].sort((a, b) => a.time.localeCompare(b.time));
  }, [selected, data, openEvent, openTask, openGoal]);

  const scheduleTask = (t: Task) => {
    if (!pending) return;
    const start = pending.allDay ? new Date(toDayKey(pending.start) + "T09:00") : pending.start;
    const end = pending.allDay ? new Date(start.getTime() + (t.estimateMinutes || 60) * 60000) : pending.end;
    upsert("tasks", { ...t, scheduledStart: start.toISOString(), scheduledEnd: end.toISOString(), dueDate: t.dueDate ?? toDayKey(start) });
    toast({ kind: "success", title: "Đã xếp lịch nhiệm vụ", description: `${fmt(start, "HH:mm")} – ${fmt(end, "HH:mm, dd/MM")}` });
    setPending(null);
  };

  return (
    <div>
      <PageHeader
        title="Lịch cá nhân"
        description="Sự kiện, lịch học, lịch thi, deadline và time blocking."
        actions={
          <>
            <Button variant="outline" onClick={() => openTask({ initial: { dueDate: selected } })}>
              <CheckSquare /> Nhiệm vụ
            </Button>
            <Button onClick={() => openEvent({ initial: { start: new Date(selected + "T09:00").toISOString(), end: new Date(selected + "T10:00").toISOString() } })}>
              <CalendarPlus /> Sự kiện mới
            </Button>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <Card className="min-w-0 p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap gap-4 text-sm">
            {(
              [
                ["events", "Sự kiện"],
                ["tasks", "Nhiệm vụ"],
                ["goals", "Mục tiêu"],
              ] as [keyof Show, string][]
            ).map(([k, l]) => (
              <label key={k} className="flex items-center gap-2 text-muted-fg">
                <Checkbox size="sm" checked={show[k]} onChange={(v) => setShow({ ...show, [k]: v })} />
                {l}
              </label>
            ))}
          </div>
          <PmCalendar
            ref={calRef}
            initialView="timeGridWeek"
            initialDate={initialDate}
            headerToolbar={{ start: "prev,next today", center: "title", end: "timeGridDay,timeGridWeek,dayGridMonth,multiMonthYear,listWeek" }}
            height={760}
            scrollTime="07:00:00"
            nowIndicator
            editable
            selectable
            selectMirror
            dayMaxEvents={3}
            events={fcEvents}
            datesSet={(info) => setRange({ start: info.start, end: info.end })}
            dateClick={(info) => setSelected(info.dateStr.slice(0, 10))}
            select={(info) => {
              setSelected(info.startStr.slice(0, 10));
              const multi = info.allDay && info.end.getTime() - info.start.getTime() <= 86400000;
              if (!info.allDay || !multi) setPending({ start: info.start, end: info.end, allDay: info.allDay });
              calRef.current?.getApi().unselect();
            }}
            eventClick={(info) => {
              const { kind, id } = info.event.extendedProps as { kind: string; id: string };
              if (kind === "event") {
                const ev = data.events.find((x) => x.id === id);
                if (ev) openEvent({ event: ev });
              } else if (kind === "goal") {
                const g = data.goals.find((x) => x.id === id);
                if (g) openGoal({ goal: g });
              } else {
                const t = data.tasks.find((x) => x.id === id);
                if (t) openTask({ task: t });
              }
            }}
            eventDrop={handleChange}
            eventResize={handleChange}
          />
          <p className="mt-2 text-xs text-muted-fg">
            Kéo trên lịch để tạo sự kiện hoặc xếp khung giờ cho nhiệm vụ · Kéo thả để đổi thời gian · Kéo cạnh dưới để đổi thời lượng
          </p>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={capitalize(fmt(selected, "EEEE, dd/MM/yyyy"))} icon={<NotebookPen />} subtitle={selected === today ? "Hôm nay" : undefined} />
            <div className="grid gap-4 px-5 pb-5">
              {dayAgenda.length === 0 ? (
                <p className="text-sm text-muted-fg">Không có lịch trong ngày này.</p>
              ) : (
                <ul className="space-y-1">
                  {dayAgenda.map((a) => (
                    <li key={a.key}>
                      <button onClick={a.open} className="flex w-full items-start gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-card-muted">
                        <span className="tabular w-14 shrink-0 pt-0.5 text-xs text-muted-fg">{a.time}</span>
                        <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: a.color }} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm">{a.title}</span>
                          <span className="text-[11px] text-muted-fg">{a.sub}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <DayNoteBox date={selected} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Phân loại màu" />
            <div className="flex flex-wrap gap-x-4 gap-y-2 px-5 pb-5 text-xs text-muted-fg">
              {Object.entries(EVENT_TYPE_LABEL).map(([k, v]) => (
                <span key={k} className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full" style={{ background: EVENT_TYPE_COLOR[k as keyof typeof EVENT_TYPE_COLOR] }} />
                  {v}
                </span>
              ))}
              <span className="flex items-center gap-1.5">☐ Nhiệm vụ</span>
              <span className="flex items-center gap-1.5">🎯 Mục tiêu</span>
            </div>
          </Card>
        </div>
      </div>

      <Dialog open={!!pending} onClose={() => setPending(null)} title="Bạn muốn thêm gì vào khung giờ này?" size="sm">
        {pending && (
          <div className="grid gap-4">
            <p className="text-sm text-muted-fg">
              {pending.allDay ? capitalize(fmt(pending.start, "EEEE, dd/MM")) : `${fmt(pending.start, "HH:mm")} – ${fmt(pending.end, "HH:mm, EEEE dd/MM")}`}
            </p>
            <Button
              onClick={() => {
                const p = pending;
                setPending(null);
                openEvent({
                  initial: {
                    start: p.start.toISOString(),
                    end: p.allDay ? p.start.toISOString() : p.end.toISOString(),
                    allDay: p.allDay,
                  },
                });
              }}
            >
              <CalendarPlus /> Tạo sự kiện
            </Button>
            <div className="rounded-xl border border-border p-3">
              <Field label="Xếp lịch cho nhiệm vụ có sẵn (time blocking)">
                <div className="flex gap-2">
                  <Select value={pickTask} onChange={(e) => setPickTask(e.target.value)}>
                    <option value="">— Chọn nhiệm vụ —</option>
                    {unscheduled.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </Select>
                  <Button
                    variant="secondary"
                    disabled={!pickTask}
                    onClick={() => {
                      const t = data.tasks.find((x) => x.id === pickTask);
                      if (t) scheduleTask(t);
                      setPickTask("");
                    }}
                  >
                    Xếp lịch
                  </Button>
                </div>
              </Field>
              <button
                className={cn("mt-2 flex items-center gap-1 text-xs text-primary-strong hover:underline")}
                onClick={() => {
                  const p = pending;
                  setPending(null);
                  const start = p.allDay ? new Date(toDayKey(p.start) + "T09:00") : p.start;
                  const end = p.allDay ? new Date(start.getTime() + 3600000) : p.end;
                  openTask({ initial: { dueDate: toDayKey(start), scheduledStart: start.toISOString(), scheduledEnd: end.toISOString() } });
                }}
              >
                <Plus className="size-3.5" /> Hoặc tạo nhiệm vụ mới trong khung giờ này
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
