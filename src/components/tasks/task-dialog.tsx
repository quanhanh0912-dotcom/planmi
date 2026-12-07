"use client";

import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Link2, Plus, Timer, Trash2, X } from "lucide-react";
import type { Attachment, Priority, Recurrence, Task, TaskStatus } from "@/lib/types";
import { newTask } from "@/lib/defaults";
import { LEVEL_LABEL, RECURRENCE_LABEL, uid } from "@/lib/utils";
import { taskActualMinutes } from "@/lib/logic";
import { useStore } from "@/store/store";
import { Dialog, ConfirmDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge, Checkbox, ColorPicker, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "next/navigation";

export const PRIORITY_LABEL: Record<Priority, string> = { high: "Cao", medium: "Trung bình", low: "Thấp" };
export const PRIORITY_COLOR: Record<Priority, string> = { high: "#E5582A", medium: "#D99A2B", low: "#2A9D97" };
export const STATUS_LABEL: Record<TaskStatus, string> = { todo: "Chưa bắt đầu", in_progress: "Đang thực hiện", done: "Hoàn thành" };

export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  return format(new Date(iso), "yyyy-MM-dd'T'HH:mm");
}
export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export function TaskDialog({
  open,
  onClose,
  task,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  task?: Task | null;
  initial?: Partial<Task>;
}) {
  const { data, upsert, remove, setTaskStatus } = useStore();
  const toast = useToast();
  const router = useRouter();
  const [draft, setDraft] = useState<Task>(() => task ?? newTask(initial));
  const [labelInput, setLabelInput] = useState("");
  const [subInput, setSubInput] = useState("");
  const [link, setLink] = useState({ name: "", url: "" });
  const [confirmDel, setConfirmDel] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft(task ?? newTask(initial));
      setError("");
      setLabelInput("");
      setSubInput("");
      setLink({ name: "", url: "" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id]);

  const set = <K extends keyof Task>(k: K, v: Task[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const isNew = !task;

  const allLabels = useMemo(() => [...new Set(data.tasks.flatMap((t) => t.labels))].sort(), [data.tasks]);
  const goals = useMemo(() => [...data.goals].sort((a, b) => b.periodStart.localeCompare(a.periodStart)), [data.goals]);
  const actual = task ? taskActualMinutes(task, data.focusSessions) - (task.manualMinutes || 0) : 0;

  const addLabel = (raw: string) => {
    const l = raw.trim().replace(/^#/, "");
    if (l && !draft.labels.includes(l)) set("labels", [...draft.labels, l]);
    setLabelInput("");
  };

  const addLink = () => {
    let url = link.url.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = "https://" + url;
    try {
      new URL(url);
    } catch {
      setError("Đường link không hợp lệ");
      return;
    }
    const att: Attachment = { id: uid(), name: link.name.trim() || url.replace(/^https?:\/\//, "").slice(0, 40), url };
    set("attachments", [...draft.attachments, att]);
    setLink({ name: "", url: "" });
    setError("");
  };

  const save = () => {
    if (!draft.title.trim()) return setError("Vui lòng nhập tên nhiệm vụ");
    if (draft.startDate && draft.dueDate && draft.dueDate < draft.startDate) return setError("Deadline phải sau ngày bắt đầu");
    if (draft.scheduledStart && draft.scheduledEnd && draft.scheduledEnd <= draft.scheduledStart)
      return setError("Giờ kết thúc phải sau giờ bắt đầu");
    const subtasks = subInput.trim() ? [...draft.subtasks, { id: uid(), title: subInput.trim(), done: false }] : draft.subtasks;
    const clean = { ...draft, subtasks, title: draft.title.trim() };
    const prevStatus = task?.status;
    if (clean.status === "done" && prevStatus !== "done") {
      upsert("tasks", { ...clean, status: prevStatus ?? "todo" });
      setTaskStatus(clean, "done");
    } else {
      upsert("tasks", { ...clean, completedAt: clean.status === "done" ? (clean.completedAt ?? new Date().toISOString()) : null });
    }
    toast({ kind: "success", title: isNew ? "Đã tạo nhiệm vụ" : "Đã lưu nhiệm vụ" });
    onClose();
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={isNew ? "Nhiệm vụ mới" : "Chi tiết nhiệm vụ"}
        size="lg"
        footer={
          <>
            {!isNew && (
              <Button variant="ghost" className="mr-auto text-danger" onClick={() => setConfirmDel(true)}>
                <Trash2 /> Xóa
              </Button>
            )}
            {!isNew && draft.status !== "done" && (
              <Button
                variant="outline"
                onClick={() => {
                  onClose();
                  router.push(`/focus?task=${draft.id}`);
                }}
              >
                <Timer /> Tập trung
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Hủy
            </Button>
            <Button onClick={save}>{isNew ? "Tạo nhiệm vụ" : "Lưu"}</Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Input
            placeholder="Tên nhiệm vụ, ví dụ: Học 30 từ vựng IELTS"
            value={draft.title}
            onChange={(e) => set("title", e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
            className="h-11 text-base font-medium"
            aria-label="Tên nhiệm vụ"
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Trạng thái">
              <Select value={draft.status} onChange={(e) => set("status", e.target.value as TaskStatus)}>
                {Object.entries(STATUS_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Ưu tiên">
              <Select value={draft.priority} onChange={(e) => set("priority", e.target.value as Priority)}>
                {Object.entries(PRIORITY_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Ngày bắt đầu">
              <Input type="date" value={draft.startDate ?? ""} onChange={(e) => set("startDate", e.target.value || null)} />
            </Field>
            <Field label="Deadline">
              <Input type="date" value={draft.dueDate ?? ""} onChange={(e) => set("dueDate", e.target.value || null)} />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Liên kết mục tiêu">
              <Select value={draft.goalId ?? ""} onChange={(e) => set("goalId", e.target.value || null)}>
                <option value="">— Không liên kết —</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    [{LEVEL_LABEL[g.level]}] {g.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Lặp lại">
              <Select value={draft.recurrence} onChange={(e) => set("recurrence", e.target.value as Recurrence)}>
                {Object.entries(RECURRENCE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Khung giờ thực hiện (time blocking) – bắt đầu">
              <Input type="datetime-local" value={toLocalInput(draft.scheduledStart)} onChange={(e) => {
                const v = fromLocalInput(e.target.value);
                setDraft((d) => ({
                  ...d,
                  scheduledStart: v,
                  scheduledEnd: v && (!d.scheduledEnd || d.scheduledEnd <= v) ? new Date(new Date(v).getTime() + (d.estimateMinutes || 60) * 60000).toISOString() : d.scheduledEnd,
                }));
              }} />
            </Field>
            <Field label="Kết thúc">
              <Input type="datetime-local" value={toLocalInput(draft.scheduledEnd)} onChange={(e) => set("scheduledEnd", fromLocalInput(e.target.value))} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Thời gian dự kiến (phút)">
              <Input
                type="number"
                min={0}
                value={draft.estimateMinutes ?? ""}
                onChange={(e) => set("estimateMinutes", e.target.value ? Math.max(0, parseInt(e.target.value, 10)) : null)}
              />
            </Field>
            <Field label={`Thời gian thực tế (phút)${actual ? ` · ${actual}p từ phiên tập trung` : ""}`}>
              <Input
                type="number"
                min={0}
                value={draft.manualMinutes || ""}
                placeholder="Nhập thêm thủ công"
                onChange={(e) => set("manualMinutes", e.target.value ? Math.max(0, parseInt(e.target.value, 10)) : 0)}
              />
            </Field>
          </div>

          <Field label="Checklist / nhiệm vụ con">
            <div className="grid gap-1.5">
              {draft.subtasks.map((s) => (
                <div key={s.id} className="group flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-card-muted">
                  <Checkbox
                    size="sm"
                    checked={s.done}
                    onChange={(v) => set("subtasks", draft.subtasks.map((x) => (x.id === s.id ? { ...x, done: v } : x)))}
                  />
                  <input
                    className="flex-1 bg-transparent text-sm focus:outline-none"
                    value={s.title}
                    onChange={(e) => set("subtasks", draft.subtasks.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))}
                  />
                  <button
                    className="text-muted-fg opacity-0 group-hover:opacity-100"
                    onClick={() => set("subtasks", draft.subtasks.filter((x) => x.id !== s.id))}
                    aria-label="Xóa nhiệm vụ con"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <Input
                  placeholder="Thêm bước nhỏ rồi nhấn Enter"
                  value={subInput}
                  onChange={(e) => setSubInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && subInput.trim()) {
                      e.preventDefault();
                      set("subtasks", [...draft.subtasks, { id: uid(), title: subInput.trim(), done: false }]);
                      setSubInput("");
                    }
                  }}
                />
              </div>
            </div>
          </Field>

          <Field label="Nhãn">
            <div className="flex flex-wrap items-center gap-1.5">
              {draft.labels.map((l) => (
                <Badge key={l} className="gap-1">
                  #{l}
                  <button onClick={() => set("labels", draft.labels.filter((x) => x !== l))} aria-label={`Bỏ nhãn ${l}`}>
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
              <input
                list="pm-labels"
                className="h-8 min-w-32 flex-1 rounded-lg bg-transparent px-2 text-sm focus:outline-none"
                placeholder="Thêm nhãn, Enter để lưu"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === ",") && labelInput.trim()) {
                    e.preventDefault();
                    addLabel(labelInput);
                  }
                }}
                onBlur={() => labelInput.trim() && addLabel(labelInput)}
              />
              <datalist id="pm-labels">
                {allLabels.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </div>
          </Field>

          <Field label="Màu sắc">
            <ColorPicker value={draft.color} onChange={(c) => set("color", c)} />
          </Field>

          <Field label="Ghi chú">
            <Textarea value={draft.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Ghi chú thêm cho nhiệm vụ…" />
          </Field>

          <Field label="Tài liệu đính kèm (đường link)">
            <div className="grid gap-2">
              {draft.attachments.map((a) => (
                <div key={a.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                  <Link2 className="size-4 text-muted-fg" />
                  <a href={a.url} target="_blank" rel="noreferrer" className="flex-1 truncate text-primary-strong hover:underline">
                    {a.name}
                  </a>
                  <button onClick={() => set("attachments", draft.attachments.filter((x) => x.id !== a.id))} aria-label="Xóa tài liệu">
                    <X className="size-4 text-muted-fg" />
                  </button>
                </div>
              ))}
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input placeholder="Tên (tuỳ chọn)" value={link.name} onChange={(e) => setLink({ ...link, name: e.target.value })} className="sm:w-40" />
                <Input
                  placeholder="https://… (Google Drive, YouTube, website)"
                  value={link.url}
                  onChange={(e) => setLink({ ...link, url: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addLink())}
                />
                <Button variant="outline" onClick={addLink}>
                  <Plus /> Thêm
                </Button>
              </div>
            </div>
          </Field>
          {!isNew && (
            <Field label="Tài liệu từ thư viện">
              <div className="flex flex-wrap gap-2">
                {data.library
                  .filter((d) => d.taskId === draft.id)
                  .map((d) => (
                    <button
                      key={d.id}
                      onClick={() => {
                        onClose();
                        router.push(`/library?id=${d.id}`);
                      }}
                      className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm hover:bg-card-muted"
                    >
                      <Link2 className="size-3.5 text-muted-fg" /> {d.title}
                    </button>
                  ))}
                <select
                  value=""
                  onChange={(e) => {
                    const d = data.library.find((x) => x.id === e.target.value);
                    if (d) upsert("library", { ...d, taskId: draft.id });
                  }}
                  className="h-8 rounded-full border border-dashed border-border-strong bg-card px-3 text-sm text-muted-fg"
                  aria-label="Liên kết tài liệu"
                >
                  <option value="">+ Liên kết tài liệu…</option>
                  {data.library
                    .filter((d) => d.taskId !== draft.id)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                </select>
              </div>
            </Field>
          )}
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      </Dialog>
      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title="Xóa nhiệm vụ?"
        message={`“${draft.title}” sẽ bị xóa vĩnh viễn.`}
        onConfirm={() => {
          remove("tasks", draft.id);
          toast({ kind: "info", title: "Đã xóa nhiệm vụ" });
          onClose();
        }}
      />
    </>
  );
}
