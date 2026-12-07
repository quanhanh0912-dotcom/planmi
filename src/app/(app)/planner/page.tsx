"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, ChevronDown, ChevronLeft, ChevronRight, CornerDownRight, GitBranch, ListPlus, NotebookPen, Pencil, Plus, Target } from "lucide-react";
import type { Goal, GoalLevel, PlanReview } from "@/lib/types";
import { useStore } from "@/store/store";
import { useQuickCreate } from "@/components/layout/quick-create";
import { Badge, Card, CardHeader, Checkbox, EmptyState, PageHeader, Progress, Segmented, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { TaskRow } from "@/components/tasks/task-row";
import { childLevel, cn, fmt, formatMinutes, LEVEL_LABEL, LEVELS, parentLevel, parseDay, periodEnd, periodLabel, periodShift, periodStartOf, nowISO } from "@/lib/utils";

type View = GoalLevel | "tree";

function GoalCard({ goal, depth = 0, showTasks = true }: { goal: Goal; depth?: number; showTasks?: boolean }) {
  const { data, derived, upsert } = useStore();
  const { openGoal, openTask } = useQuickCreate();
  const [open, setOpen] = useState(depth === 0);
  const info = derived.progress.get(goal.id);
  const children = data.goals.filter((g) => g.parentId === goal.id);
  const tasks = data.tasks.filter((t) => t.goalId === goal.id);
  const parent = data.goals.find((g) => g.id === goal.parentId);
  const cl = childLevel(goal.level);
  const hasItems = children.length + tasks.length > 0;

  return (
    <div className={cn(depth > 0 && "border-l border-border pl-4")}>
      <div className={cn("rounded-[12px] p-4", depth === 0 ? "border border-border bg-card shadow-soft" : "bg-card-muted/60")}>
        <div className="flex items-start gap-3">
          <Checkbox
            checked={!!info?.complete}
            onChange={(v) => upsert("goals", { ...goal, done: v, completedAt: v ? nowISO() : null })}
            label="Hoàn thành mục tiêu"
            className="mt-0.5"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="size-2 rounded-full" style={{ background: goal.color }} />
              <p className={cn("font-medium", info?.complete && "text-muted-fg line-through")}>{goal.title}</p>
              {depth > 0 && <Badge variant="outline">{LEVEL_LABEL[goal.level]}</Badge>}
            </div>
            {goal.description && <p className="mt-1 text-sm whitespace-pre-line text-muted-fg">{goal.description}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-fg">
              {goal.dueDate && (
                <span className="flex items-center gap-1">
                  <CalendarClock className="size-3.5" /> Hạn {fmt(goal.dueDate, "dd/MM/yyyy")}
                </span>
              )}
              {parent && depth === 0 && (
                <span className="flex items-center gap-1">
                  <CornerDownRight className="size-3.5" /> {parent.title}
                </span>
              )}
              {children.length > 0 && <span>{children.length} mục tiêu con</span>}
              {tasks.length > 0 && (
                <span>
                  {info?.tasksDone}/{tasks.length} nhiệm vụ
                </span>
              )}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <Progress value={info?.progress ?? 0} color={goal.color} className="h-1.5" />
              <span className="tabular w-10 text-right text-xs font-medium">{Math.round((info?.progress ?? 0) * 100)}%</span>
            </div>
            {!hasItems && !goal.done && <p className="mt-2 text-[11px] text-muted-fg">Thêm nhiệm vụ hoặc mục tiêu con để tiến độ tự cập nhật.</p>}
          </div>
          <div className="flex shrink-0 items-center">
            <Button variant="ghost" size="icon-sm" onClick={() => openGoal({ goal })} aria-label="Chỉnh sửa mục tiêu" title="Chỉnh sửa / sao chép / xóa">
              <Pencil />
            </Button>
            {hasItems && (
              <Button variant="ghost" size="icon-sm" onClick={() => setOpen(!open)} aria-label="Mở rộng">
                <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
              </Button>
            )}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 pl-8">
          <Button variant="ghost" size="sm" onClick={() => openTask({ initial: { goalId: goal.id, dueDate: goal.level === "day" ? goal.periodStart : goal.dueDate } })}>
            <ListPlus /> Thêm nhiệm vụ
          </Button>
          {cl && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openGoal({ initial: { level: cl, parentId: goal.id, periodStart: periodStartOf(cl, parseDay(goal.periodStart), data.profile.weekStartsOn), color: goal.color } })}
            >
              <GitBranch /> Chia nhỏ thành mục tiêu {LEVEL_LABEL[cl].toLowerCase()}
            </Button>
          )}
        </div>
      </div>
      {open && hasItems && (
        <div className="mt-2 ml-5 space-y-2">
          {children
            .sort((a, b) => a.periodStart.localeCompare(b.periodStart))
            .map((c) => (
              <GoalCard key={c.id} goal={c} depth={depth + 1} showTasks={showTasks} />
            ))}
          {showTasks && tasks.length > 0 && (
            <div className="border-l border-border pl-2">
              {tasks.map((t) => (
                <TaskRow key={t.id} task={t} compact onOpen={() => openTask({ task: t })} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ReviewBox({ level, periodStart }: { level: GoalLevel; periodStart: string }) {
  const { data, upsert } = useStore();
  const id = `${level}:${periodStart}`;
  const existing = data.reviews.find((r) => r.id === id);
  const [text, setText] = useState(existing?.text ?? "");
  const [saved, setSaved] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText(data.reviews.find((r) => r.id === id)?.text ?? "");
    setSaved(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <p className="text-xs font-medium text-muted-fg">Nhìn lại & bài học rút ra</p>
        <span className="text-[11px] text-muted-fg">{saved ? "Đã lưu" : "Đang lưu…"}</span>
      </div>
      <Textarea
        value={text}
        placeholder="Điều gì đã làm tốt? Điều gì cần cải thiện ở kỳ sau?"
        className="min-h-28"
        onChange={(e) => {
          const v = e.target.value;
          setText(v);
          setSaved(false);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            const r: PlanReview = { id, level, periodStart, text: v, updatedAt: nowISO() };
            upsert("reviews", r);
            setSaved(true);
          }, 600);
        }}
      />
    </div>
  );
}

export default function PlannerPage() {
  const { data, today, derived } = useStore();
  const { openGoal } = useQuickCreate();
  const ws = data.profile.weekStartsOn;
  const [view, setView] = useState<View>("month");
  const [anchor, setAnchor] = useState<Record<GoalLevel, string>>(() => {
    const d = parseDay(today);
    return Object.fromEntries(LEVELS.map((l) => [l, periodStartOf(l, d, ws)])) as Record<GoalLevel, string>;
  });

  const level = view === "tree" ? null : view;
  const ps = level ? anchor[level] : "";

  const goals = useMemo(
    () => (level ? data.goals.filter((g) => g.level === level && g.periodStart === ps).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []),
    [data.goals, level, ps],
  );

  const summary = useMemo(() => {
    if (!level) return null;
    const end = periodEnd(level, ps);
    const complete = goals.filter((g) => derived.progress.get(g.id)?.complete).length;
    const avg = goals.length ? goals.reduce((a, g) => a + (derived.progress.get(g.id)?.progress ?? 0), 0) / goals.length : 0;
    const tasksInPeriod = data.tasks.filter((t) => t.dueDate && t.dueDate >= ps && t.dueDate <= end);
    const tasksDone = tasksInPeriod.filter((t) => t.status === "done").length;
    const focusMin = data.focusSessions.filter((s) => s.localDate >= ps && s.localDate <= end).reduce((a, s) => a + s.focusSeconds, 0) / 60;
    const pl = parentLevel(level);
    const parents = pl ? data.goals.filter((g) => g.level === pl && g.periodStart <= ps && periodEnd(pl, g.periodStart) >= end) : [];
    return { complete, avg, tasksInPeriod: tasksInPeriod.length, tasksDone, focusMin, parents, end };
  }, [level, ps, goals, derived.progress, data.tasks, data.focusSessions, data.goals]);

  const roots = useMemo(
    () => data.goals.filter((g) => !g.parentId || !data.goals.some((p) => p.id === g.parentId)).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || b.periodStart.localeCompare(a.periodStart)),
    [data.goals],
  );

  const shift = (n: number) => level && setAnchor({ ...anchor, [level]: periodShift(level, anchor[level], n) });
  const isCurrent = level ? ps === periodStartOf(level, parseDay(today), ws) : true;

  return (
    <div>
      <PageHeader
        title="Kế hoạch"
        description="Đặt mục tiêu lớn và chia nhỏ: năm → quý → tháng → tuần → ngày → nhiệm vụ."
        actions={
          <Button onClick={() => openGoal({ initial: level ? { level, periodStart: ps, dueDate: periodEnd(level, ps) } : undefined })}>
            <Plus /> Mục tiêu mới
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="scroll-soft overflow-x-auto">
          <Segmented<View>
            value={view}
            onChange={setView}
            options={[...LEVELS.map((l) => ({ value: l as View, label: LEVEL_LABEL[l] })), { value: "tree", label: "Cây mục tiêu", icon: <GitBranch /> }]}
          />
        </div>
        {level && (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" onClick={() => shift(-1)} aria-label="Kỳ trước">
              <ChevronLeft />
            </Button>
            <p className="min-w-44 text-center text-sm font-semibold">{periodLabel(level, ps)}</p>
            <Button variant="ghost" size="icon-sm" onClick={() => shift(1)} aria-label="Kỳ sau">
              <ChevronRight />
            </Button>
            {!isCurrent && (
              <Button variant="outline" size="sm" onClick={() => setAnchor({ ...anchor, [level]: periodStartOf(level, parseDay(today), ws) })}>
                Hiện tại
              </Button>
            )}
          </div>
        )}
      </div>

      {view === "tree" ? (
        <div className="space-y-3">
          {roots.length === 0 ? (
            <Card>
              <EmptyState icon={<Target />} title="Chưa có mục tiêu nào" description="Bắt đầu từ một mục tiêu năm, rồi chia nhỏ dần để biết mỗi ngày cần làm gì." action={<Button onClick={() => openGoal({ initial: { level: "year", periodStart: anchor.year, dueDate: periodEnd("year", anchor.year) } })}><Plus /> Mục tiêu năm</Button>} />
            </Card>
          ) : (
            roots.map((g) => (
              <div key={g.id}>
                <p className="mb-1.5 text-xs font-medium text-muted-fg">
                  {LEVEL_LABEL[g.level]} · {periodLabel(g.level, g.periodStart)}
                </p>
                <GoalCard goal={g} />
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-3">
            {summary && summary.parents.length > 0 && (
              <div className="rounded-[12px] bg-secondary/50 px-4 py-3 text-sm">
                <p className="mb-1 text-xs font-medium text-muted-fg">Hướng tới mục tiêu {LEVEL_LABEL[parentLevel(level!)!].toLowerCase()}:</p>
                <div className="flex flex-wrap gap-2">
                  {summary.parents.map((p) => (
                    <button key={p.id} onClick={() => openGoal({ goal: p })} className="flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs hover:shadow-soft">
                      <span className="size-1.5 rounded-full" style={{ background: p.color }} />
                      {p.title} · {Math.round((derived.progress.get(p.id)?.progress ?? 0) * 100)}%
                    </button>
                  ))}
                </div>
              </div>
            )}
            {goals.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<Target />}
                  title={`Chưa có mục tiêu cho ${periodLabel(level!, ps).toLowerCase()}`}
                  description="Một vài mục tiêu rõ ràng sẽ giúp bạn biết nên ưu tiên điều gì."
                  action={
                    <Button onClick={() => openGoal({ initial: { level: level!, periodStart: ps, dueDate: periodEnd(level!, ps) } })}>
                      <Plus /> Thêm mục tiêu
                    </Button>
                  }
                />
              </Card>
            ) : (
              goals.map((g) => <GoalCard key={g.id} goal={g} />)
            )}
          </div>
          {summary && (
            <Card className="h-fit">
              <CardHeader title="Tổng kết kỳ" icon={<NotebookPen />} subtitle={`${fmt(ps, "dd/MM")} – ${fmt(summary.end, "dd/MM/yyyy")}`} />
              <div className="grid gap-4 px-5 pb-5">
                <div>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span>Tiến độ trung bình</span>
                    <span className="tabular font-semibold">{Math.round(summary.avg * 100)}%</span>
                  </div>
                  <Progress value={summary.avg} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-card-muted p-2.5">
                    <p className="tabular text-lg font-semibold">
                      {summary.complete}/{goals.length}
                    </p>
                    <p className="text-[11px] text-muted-fg">mục tiêu đạt</p>
                  </div>
                  <div className="rounded-xl bg-card-muted p-2.5">
                    <p className="tabular text-lg font-semibold">
                      {summary.tasksDone}/{summary.tasksInPeriod}
                    </p>
                    <p className="text-[11px] text-muted-fg">nhiệm vụ</p>
                  </div>
                  <div className="rounded-xl bg-card-muted p-2.5">
                    <p className="tabular text-lg font-semibold">{Math.round(summary.focusMin / 6) / 10}h</p>
                    <p className="text-[11px] text-muted-fg">tập trung</p>
                  </div>
                </div>
                <p className="text-xs text-muted-fg">
                  {summary.focusMin > 0 ? `Bạn đã tập trung ${formatMinutes(summary.focusMin)} trong kỳ này.` : "Chưa có phiên tập trung nào trong kỳ này."}
                </p>
                <ReviewBox level={level!} periodStart={ps} />
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
