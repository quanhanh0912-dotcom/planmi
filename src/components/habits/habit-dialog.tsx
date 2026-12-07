"use client";

import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import type { Habit, HabitFrequency } from "@/lib/types";
import { newHabit } from "@/lib/defaults";
import { HABIT_ICONS, WEEKDAY_SHORT } from "@/lib/habits";
import { cn } from "@/lib/utils";
import { useStore } from "@/store/store";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ColorPicker, Field, Input, Segmented, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function HabitDialog({ open, onClose, habit, initial }: { open: boolean; onClose: () => void; habit?: Habit | null; initial?: Partial<Habit> }) {
  const { upsert, remove, today } = useStore();
  const toast = useToast();
  const [draft, setDraft] = useState<Habit>(() => habit ?? newHabit({ startDate: today, ...initial }));
  const [error, setError] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  const isNew = !habit;

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft(habit ?? newHabit({ startDate: today, ...initial }));
      setError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, habit?.id]);

  const set = <K extends keyof Habit>(k: K, v: Habit[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const save = () => {
    if (!draft.title.trim()) return setError("Vui lòng nhập tên thói quen");
    if (draft.frequency === "days" && draft.daysOfWeek.length === 0) return setError("Hãy chọn ít nhất một ngày trong tuần");
    if (!(draft.target > 0)) return setError("Mục tiêu mỗi lần phải lớn hơn 0");
    upsert("habits", { ...draft, title: draft.title.trim(), unit: draft.unit.trim() });
    if (draft.reminderTime && typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
    toast({ kind: "success", title: isNew ? "Đã tạo thói quen" : "Đã lưu thói quen" });
    onClose();
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={isNew ? "Thói quen mới" : "Chỉnh sửa thói quen"}
        footer={
          <>
            {!isNew && (
              <>
                <Button variant="ghost" className="text-danger" onClick={() => setConfirmDel(true)}>
                  <Trash2 /> Xóa
                </Button>
                <Button
                  variant="ghost"
                  className="mr-auto"
                  onClick={() => {
                    upsert("habits", { ...draft, archived: !draft.archived });
                    toast({ kind: "success", title: draft.archived ? "Đã khôi phục thói quen" : "Đã lưu trữ thói quen" });
                    onClose();
                  }}
                >
                  {draft.archived ? <ArchiveRestore /> : <Archive />} {draft.archived ? "Khôi phục" : "Lưu trữ"}
                </Button>
              </>
            )}
            <Button variant="ghost" onClick={onClose}>
              Hủy
            </Button>
            <Button onClick={save}>{isNew ? "Tạo thói quen" : "Lưu"}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] text-2xl" style={{ background: `color-mix(in srgb, ${draft.color} 18%, transparent)` }}>
              {draft.icon}
            </span>
            <Field label="Tên thói quen" className="flex-1">
              <Input value={draft.title} onChange={(e) => set("title", e.target.value)} placeholder="Ví dụ: Đọc sách" maxLength={200} />
            </Field>
          </div>

          <Field label="Biểu tượng">
            <div className="flex flex-wrap gap-1.5">
              {HABIT_ICONS.map((i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => set("icon", i)}
                  className={cn("flex size-9 items-center justify-center rounded-[10px] text-lg transition hover:bg-card-muted", draft.icon === i && "bg-secondary ring-2 ring-primary/40")}
                  aria-label={`Biểu tượng ${i}`}
                >
                  {i}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Màu sắc">
            <ColorPicker value={draft.color} onChange={(c) => set("color", c)} />
          </Field>

          <Field label="Tần suất">
            <Segmented<HabitFrequency>
              value={draft.frequency}
              onChange={(v) => set("frequency", v)}
              options={[
                { value: "daily", label: "Mỗi ngày" },
                { value: "days", label: "Chọn thứ" },
                { value: "weekly", label: "Số lần / tuần" },
              ]}
            />
            {draft.frequency === "days" && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {DAY_ORDER.map((d) => {
                  const on = draft.daysOfWeek.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => set("daysOfWeek", on ? draft.daysOfWeek.filter((x) => x !== d) : [...draft.daysOfWeek, d])}
                      className={cn("h-9 w-11 rounded-[10px] border text-sm font-semibold transition", on ? "border-primary bg-primary text-primary-fg" : "border-border text-muted-fg hover:border-primary")}
                    >
                      {WEEKDAY_SHORT[d]}
                    </button>
                  );
                })}
              </div>
            )}
            {draft.frequency === "weekly" && (
              <div className="mt-2.5 flex items-center gap-2 text-sm">
                <Input type="number" min={1} max={7} value={draft.timesPerWeek} onChange={(e) => set("timesPerWeek", Math.max(1, Math.min(7, Number(e.target.value) || 1)))} className="w-20" />
                lần mỗi tuần
              </div>
            )}
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Mục tiêu mỗi lần">
              <div className="flex gap-2">
                <Input type="number" min={1} step="any" value={draft.target} onChange={(e) => set("target", Math.max(0, Number(e.target.value)))} className="w-24" />
                <Input value={draft.unit} onChange={(e) => set("unit", e.target.value)} placeholder="đơn vị (trang, từ, phút…)" maxLength={30} />
              </div>
              <p className="mt-1 text-xs text-muted-fg">Để 1 và bỏ trống đơn vị nếu chỉ cần đánh dấu đã làm.</p>
            </Field>
            <Field label="Nhắc nhở lúc">
              <div className="flex gap-2">
                <Input type="time" value={draft.reminderTime ?? ""} onChange={(e) => set("reminderTime", e.target.value || null)} />
                {draft.reminderTime && (
                  <Button variant="ghost" onClick={() => set("reminderTime", null)}>
                    Tắt
                  </Button>
                )}
              </div>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Bắt đầu từ ngày">
              <Input type="date" value={draft.startDate} max={today} onChange={(e) => e.target.value && set("startDate", e.target.value)} />
            </Field>
          </div>

          <Field label="Ghi chú / động lực">
            <Textarea value={draft.description} onChange={(e) => set("description", e.target.value)} rows={2} placeholder="Vì sao thói quen này quan trọng với bạn?" />
          </Field>

          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      </Dialog>
      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title="Xóa thói quen?"
        message="Toàn bộ lịch sử check-in của thói quen này cũng sẽ bị xóa. Nếu chỉ muốn tạm ngừng, hãy dùng Lưu trữ."
        onConfirm={() => {
          if (habit) remove("habits", habit.id);
          onClose();
        }}
      />
    </>
  );
}
