"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Trash2 } from "lucide-react";
import type { CalendarEvent, EventType, Recurrence } from "@/lib/types";
import { newEvent } from "@/lib/defaults";
import { RECURRENCE_LABEL } from "@/lib/utils";
import { useStore } from "@/store/store";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox, ColorPicker, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { fromLocalInput, toLocalInput } from "@/components/tasks/task-dialog";

export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  event: "Sự kiện",
  class: "Lịch học",
  exam: "Lịch thi",
  deadline: "Deadline",
  other: "Khác",
};

export const EVENT_TYPE_COLOR: Record<EventType, string> = {
  event: "#2A9D97",
  class: "#2F9E5B",
  exam: "#E5582A",
  deadline: "#D99A2B",
  other: "#8C7AB8",
};

const REMINDERS: { v: number | null; label: string }[] = [
  { v: null, label: "Không nhắc" },
  { v: 0, label: "Đúng giờ" },
  { v: 5, label: "Trước 5 phút" },
  { v: 15, label: "Trước 15 phút" },
  { v: 30, label: "Trước 30 phút" },
  { v: 60, label: "Trước 1 giờ" },
  { v: 1440, label: "Trước 1 ngày" },
];

export function EventDialog({
  open,
  onClose,
  event,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  event?: CalendarEvent | null;
  initial?: Partial<CalendarEvent>;
}) {
  const { upsert, remove } = useStore();
  const toast = useToast();
  const [draft, setDraft] = useState<CalendarEvent>(() => event ?? newEvent(initial));
  const [error, setError] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft(event ?? newEvent(initial));
      setError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event?.id]);

  const isNew = !event;
  const set = <K extends keyof CalendarEvent>(k: K, v: CalendarEvent[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const dayOf = (iso: string) => format(new Date(iso), "yyyy-MM-dd");

  const save = () => {
    if (!draft.title.trim()) return setError("Vui lòng nhập tên sự kiện");
    if (new Date(draft.end) < new Date(draft.start)) return setError("Thời gian kết thúc phải sau thời gian bắt đầu");
    upsert("events", { ...draft, title: draft.title.trim() });
    toast({ kind: "success", title: isNew ? "Đã thêm vào lịch" : "Đã lưu sự kiện" });
    onClose();
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={isNew ? "Sự kiện mới" : "Chỉnh sửa sự kiện"}
        footer={
          <>
            {!isNew && (
              <Button variant="ghost" className="mr-auto text-danger" onClick={() => setConfirmDel(true)}>
                <Trash2 /> Xóa
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Hủy
            </Button>
            <Button onClick={save}>{isNew ? "Thêm" : "Lưu"}</Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Input
            placeholder="Ví dụ: Thi giữa kỳ môn Kinh tế vi mô"
            value={draft.title}
            onChange={(e) => set("title", e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
            className="h-11 text-base font-medium"
            aria-label="Tên sự kiện"
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Loại">
              <Select
                value={draft.type}
                onChange={(e) => {
                  const t = e.target.value as EventType;
                  setDraft((d) => ({ ...d, type: t, color: EVENT_TYPE_COLOR[t] }));
                }}
              >
                {Object.entries(EVENT_TYPE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nhắc nhở">
              <Select
                value={draft.reminderMinutes == null ? "" : String(draft.reminderMinutes)}
                onChange={(e) => set("reminderMinutes", e.target.value === "" ? null : parseInt(e.target.value, 10))}
              >
                {REMINDERS.map((r) => (
                  <option key={String(r.v)} value={r.v == null ? "" : r.v}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={draft.allDay}
              onChange={(v) => {
                if (v) {
                  const s = new Date(dayOf(draft.start) + "T00:00");
                  const e = new Date(dayOf(draft.end) + "T00:00");
                  setDraft((d) => ({ ...d, allDay: true, start: s.toISOString(), end: e.toISOString() }));
                } else set("allDay", false);
              }}
            />
            Cả ngày
          </label>
          {draft.allDay ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Từ ngày">
                <Input
                  type="date"
                  value={dayOf(draft.start)}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    const s = new Date(e.target.value + "T00:00").toISOString();
                    setDraft((d) => ({ ...d, start: s, end: d.end < s ? s : d.end }));
                  }}
                />
              </Field>
              <Field label="Đến ngày">
                <Input
                  type="date"
                  value={dayOf(draft.end)}
                  onChange={(e) => e.target.value && set("end", new Date(e.target.value + "T00:00").toISOString())}
                />
              </Field>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bắt đầu">
                <Input
                  type="datetime-local"
                  value={toLocalInput(draft.start)}
                  onChange={(e) => {
                    const v = fromLocalInput(e.target.value);
                    if (!v) return;
                    const dur = new Date(draft.end).getTime() - new Date(draft.start).getTime();
                    setDraft((d) => ({ ...d, start: v, end: new Date(new Date(v).getTime() + Math.max(dur, 15 * 60000)).toISOString() }));
                  }}
                />
              </Field>
              <Field label="Kết thúc">
                <Input type="datetime-local" value={toLocalInput(draft.end)} onChange={(e) => {
                  const v = fromLocalInput(e.target.value);
                  if (v) set("end", v);
                }} />
              </Field>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Lặp lại">
              <Select value={draft.recurrence} onChange={(e) => set("recurrence", e.target.value as Recurrence)}>
                {Object.entries(RECURRENCE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Lặp đến ngày (tuỳ chọn)">
              <Input
                type="date"
                disabled={draft.recurrence === "none"}
                value={draft.recurrenceUntil ?? ""}
                onChange={(e) => set("recurrenceUntil", e.target.value || null)}
              />
            </Field>
          </div>
          <Field label="Màu sắc">
            <ColorPicker value={draft.color} onChange={(c) => set("color", c)} />
          </Field>
          <Field label="Ghi chú">
            <Textarea value={draft.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Địa điểm, phòng thi, tài liệu cần mang…" />
          </Field>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      </Dialog>
      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title="Xóa sự kiện?"
        message={draft.recurrence !== "none" ? "Toàn bộ chuỗi sự kiện lặp lại sẽ bị xóa." : `“${draft.title}” sẽ bị xóa khỏi lịch.`}
        onConfirm={() => {
          remove("events", draft.id);
          toast({ kind: "info", title: "Đã xóa sự kiện" });
          onClose();
        }}
      />
    </>
  );
}
