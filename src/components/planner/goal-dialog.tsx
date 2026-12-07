"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import type { Goal, GoalLevel } from "@/lib/types";
import { newGoal } from "@/lib/defaults";
import { LEVELS, LEVEL_LABEL, nowISO, parentLevel, parseDay, periodEnd, periodLabel, periodStartOf, uid } from "@/lib/utils";
import { useStore } from "@/store/store";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox, ColorPicker, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";


export function GoalDialog({
  open,
  onClose,
  goal,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  goal?: Goal | null;
  initial?: Partial<Goal>;
}) {
  const { data, upsert, remove, today, derived } = useStore();
  const toast = useToast();
  const ws = data.profile.weekStartsOn;
  const make = () => {
    const level: GoalLevel = initial?.level ?? "week";
    const ps = initial?.periodStart ?? periodStartOf(level, parseDay(today), ws);
    return newGoal(level, ps, { dueDate: periodEnd(level, ps), ...initial });
  };
  const [draft, setDraft] = useState<Goal>(() => goal ?? make());
  const [anchor, setAnchor] = useState<string>(draft.periodStart);
  const [error, setError] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    if (open) {
      const g = goal ?? make();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft(g);
      setAnchor(g.periodStart);
      setError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, goal?.id]);

  const isNew = !goal;
  const set = <K extends keyof Goal>(k: K, v: Goal[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const changePeriod = (level: GoalLevel, anchorDay: string) => {
    const ps = periodStartOf(level, parseDay(anchorDay || today), ws);
    setDraft((d) => ({
      ...d,
      level,
      periodStart: ps,
      dueDate: periodEnd(level, ps),
      parentId: d.level === level ? d.parentId : null,
    }));
  };

  const pLevel = parentLevel(draft.level);
  const parents = useMemo(() => {
    if (!pLevel) return [];
    const end = periodEnd(draft.level, draft.periodStart);
    return data.goals
      .filter((g) => g.level === pLevel && g.id !== draft.id)
      .sort((a, b) => {
        // ưu tiên mục tiêu cấp trên chứa kỳ hiện tại
        const ain = a.periodStart <= draft.periodStart && periodEnd(a.level, a.periodStart) >= end ? 0 : 1;
        const bin = b.periodStart <= draft.periodStart && periodEnd(b.level, b.periodStart) >= end ? 0 : 1;
        return ain - bin || b.periodStart.localeCompare(a.periodStart);
      });
  }, [data.goals, pLevel, draft.level, draft.periodStart, draft.id]);

  const info = goal ? derived.progress.get(goal.id) : undefined;
  const hasItems = !!info && info.childCount + info.taskCount > 0;

  const save = () => {
    if (!draft.title.trim()) return setError("Vui lòng nhập tên mục tiêu");
    upsert("goals", { ...draft, title: draft.title.trim(), completedAt: draft.done ? (draft.completedAt ?? nowISO()) : null });
    toast({ kind: "success", title: isNew ? "Đã tạo mục tiêu" : "Đã lưu mục tiêu" });
    onClose();
  };

  const duplicate = () => {
    const t = nowISO();
    upsert("goals", { ...draft, id: uid(), title: `${draft.title} (bản sao)`, done: false, completedAt: null, createdAt: t, updatedAt: t });
    toast({ kind: "success", title: "Đã sao chép mục tiêu" });
    onClose();
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={isNew ? "Mục tiêu mới" : "Chỉnh sửa mục tiêu"}
        footer={
          <>
            {!isNew && (
              <>
                <Button variant="ghost" className="text-danger" onClick={() => setConfirmDel(true)}>
                  <Trash2 /> Xóa
                </Button>
                <Button variant="ghost" className="mr-auto" onClick={duplicate}>
                  <Copy /> Sao chép
                </Button>
              </>
            )}
            <Button variant="ghost" onClick={onClose}>
              Hủy
            </Button>
            <Button onClick={save}>{isNew ? "Tạo mục tiêu" : "Lưu"}</Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Input
            placeholder="Ví dụ: Đạt IELTS 7.0"
            value={draft.title}
            onChange={(e) => set("title", e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
            className="h-11 text-base font-medium"
            aria-label="Tên mục tiêu"
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cấp độ">
              <Select value={draft.level} onChange={(e) => changePeriod(e.target.value as GoalLevel, anchor)}>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    Mục tiêu {LEVEL_LABEL[l].toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={`Thuộc kỳ · ${periodLabel(draft.level, draft.periodStart)}`}>
              <Input
                type="date"
                value={anchor}
                onChange={(e) => {
                  setAnchor(e.target.value);
                  if (e.target.value) changePeriod(draft.level, e.target.value);
                }}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={pLevel ? `Thuộc mục tiêu ${LEVEL_LABEL[pLevel].toLowerCase()}` : "Mục tiêu cấp trên"}>
              <Select value={draft.parentId ?? ""} onChange={(e) => set("parentId", e.target.value || null)} disabled={!pLevel}>
                <option value="">{pLevel ? "— Không liên kết —" : "Mục tiêu năm là cấp cao nhất"}</option>
                {parents.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} · {periodLabel(g.level, g.periodStart)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Thời hạn hoàn thành">
              <Input type="date" value={draft.dueDate ?? ""} onChange={(e) => set("dueDate", e.target.value || null)} />
            </Field>
          </div>
          <Field label="Mô tả / kết quả mong muốn">
            <Textarea value={draft.description} onChange={(e) => set("description", e.target.value)} placeholder="Cụ thể, đo lường được…" />
          </Field>
          <Field label="Màu sắc">
            <ColorPicker value={draft.color} onChange={(c) => set("color", c)} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={draft.done} onChange={(v) => set("done", v)} />
            Đánh dấu đã hoàn thành
            {hasItems && <span className="text-xs text-muted-fg">(tiến độ cũng tự cập nhật theo nhiệm vụ và mục tiêu con)</span>}
          </label>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      </Dialog>
      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title="Xóa mục tiêu?"
        message="Nhiệm vụ và mục tiêu con liên kết sẽ được giữ lại nhưng bỏ liên kết."
        onConfirm={() => {
          remove("goals", draft.id);
          toast({ kind: "info", title: "Đã xóa mục tiêu" });
          onClose();
        }}
      />
    </>
  );
}
