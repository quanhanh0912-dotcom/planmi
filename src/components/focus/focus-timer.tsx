"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2, Pause, Play, RotateCcw, Settings2, SkipForward, Square, Volume2, VolumeX } from "lucide-react";
import type { TimerMode } from "@/lib/types";
import { cn, formatClock } from "@/lib/utils";
import { MIN_PLANT_SECONDS, TREE_TIERS, treeTier } from "@/lib/logic";
import { AMBIENT_OPTIONS, currentAmbient, playAmbient, setAmbientVolume, stopAmbient, type AmbientKind } from "@/lib/audio";
import { useStore } from "@/store/store";
import { FREE_SEEDS, getItem } from "@/lib/shop";
import { useFocus } from "./focus-provider";
import { Plant, SPECIES, STAGE_LABEL, stageFromProgress } from "@/components/garden/plant";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Segmented, Select } from "@/components/ui/primitives";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";

const SLIDER_MIN = 5;
const SLIDER_MAX = 120;
const SLIDER_STEP = 5;

export const MODE_LABEL: Record<TimerMode, string> = { pomodoro: "Pomodoro", countdown: "Đếm ngược", stopwatch: "Bấm giờ" };

export function FocusSettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, updateProfile } = useStore();
  const p = data.profile;
  const [d, setD] = useState({ ...p.pomodoro, countdownMinutes: p.countdownMinutes, soundEnabled: p.soundEnabled });
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setD({ ...p.pomodoro, countdownMinutes: p.countdownMinutes, soundEnabled: p.soundEnabled });
  }, [open, p]);
  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, parseInt(v || "0", 10) || min));
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Tùy chỉnh đồng hồ"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button
            onClick={() => {
              const { countdownMinutes, soundEnabled, ...pomodoro } = d;
              updateProfile({ pomodoro, countdownMinutes, soundEnabled });
              onClose();
            }}
          >
            Lưu
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p className="text-xs font-semibold tracking-wide text-muted-fg uppercase">Pomodoro</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Thời gian học (phút)">
            <Input type="number" min={1} max={180} value={d.focusMinutes} onChange={(e) => setD({ ...d, focusMinutes: num(e.target.value, 1, 180) })} />
          </Field>
          <Field label="Nghỉ ngắn (phút)">
            <Input type="number" min={1} max={60} value={d.shortBreakMinutes} onChange={(e) => setD({ ...d, shortBreakMinutes: num(e.target.value, 1, 60) })} />
          </Field>
          <Field label="Nghỉ dài (phút)">
            <Input type="number" min={1} max={120} value={d.longBreakMinutes} onChange={(e) => setD({ ...d, longBreakMinutes: num(e.target.value, 1, 120) })} />
          </Field>
          <Field label="Số phiên trước nghỉ dài">
            <Input type="number" min={1} max={12} value={d.sessionsBeforeLongBreak} onChange={(e) => setD({ ...d, sessionsBeforeLongBreak: num(e.target.value, 1, 12) })} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={d.autoStartNext} onChange={(v) => setD({ ...d, autoStartNext: v })} />
          Tự động chuyển sang phiên học / nghỉ tiếp theo
        </label>
        <p className="text-xs font-semibold tracking-wide text-muted-fg uppercase">Đếm ngược</p>
        <Field label="Thời lượng mặc định (phút)">
          <Input type="number" min={1} max={240} value={d.countdownMinutes} onChange={(e) => setD({ ...d, countdownMinutes: num(e.target.value, 1, 240) })} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={d.soundEnabled} onChange={(v) => setD({ ...d, soundEnabled: v })} />
          Âm thanh thông báo khi kết thúc phiên
        </label>
      </div>
    </Dialog>
  );
}

export function AmbientPanel({ compact = false }: { compact?: boolean }) {
  const { data, updateProfile } = useStore();
  const [active, setActive] = useState<AmbientKind | null>(null);
  const [vol, setVol] = useState(data.profile.ambientVolume);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActive(currentAmbient());
  }, []);
  const toggle = (k: AmbientKind) => {
    if (active === k) {
      stopAmbient();
      setActive(null);
    } else {
      playAmbient(k, muted ? 0 : vol);
      setActive(k);
    }
  };
  return (
    <div>
      <div className={cn("grid gap-2", compact ? "grid-cols-5" : "grid-cols-3")}>
        {AMBIENT_OPTIONS.map((o) => (
          <button
            key={o.id}
            onClick={() => toggle(o.id)}
            className={cn(
              "flex flex-col items-center gap-1 rounded-[12px] border px-2 py-3 text-xs transition-colors",
              active === o.id ? "border-primary bg-secondary text-secondary-fg" : "border-border hover:bg-card-muted",
            )}
            aria-pressed={active === o.id}
          >
            <span className="text-xl">{o.emoji}</span>
            {!compact && o.label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          onClick={() => {
            const m = !muted;
            setMuted(m);
            setAmbientVolume(m ? 0 : vol);
          }}
          className="text-muted-fg hover:text-fg"
          aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
        >
          {muted || vol === 0 ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={vol}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            setVol(v);
            setMuted(false);
            setAmbientVolume(v);
          }}
          onMouseUp={() => updateProfile({ ambientVolume: vol })}
          onTouchEnd={() => updateProfile({ ambientVolume: vol })}
          className="flex-1 accent-[var(--primary)]"
          aria-label="Âm lượng"
        />
      </div>
    </div>
  );
}

export function FocusTimer({ compact = false }: { compact?: boolean }) {
  const { data, setTaskStatus, derived, pref, updateProfile } = useStore();
  const skin = getItem(pref("timerSkin"))?.value;
  const seeds = SPECIES.filter((sp) => FREE_SEEDS.includes(sp.id) || derived.owned.has(`seed:${sp.id}`));
  const f = useFocus();
  const { state } = f;
  const [settings, setSettings] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [full, setFull] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  const openTasks = useMemo(() => data.tasks.filter((t) => t.status !== "done").sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9")), [data.tasks]);
  const task = data.tasks.find((t) => t.id === state.taskId);
  const idle = state.status === "idle";
  const isFocus = state.phase === "focus";
  const shown = f.remaining ?? f.elapsed;
  const growth = isFocus ? (state.mode === "stopwatch" ? Math.min(1, f.elapsed / (60 * 60_000)) : f.progress) : 1;
  // Cỡ cây theo thời lượng: chỉnh bằng thanh trượt khi chưa chạy
  const canAdjust = idle && isFocus && state.mode !== "stopwatch";
  const minutes = state.mode === "countdown" ? data.profile.countdownMinutes : data.profile.pomodoro.focusMinutes;
  const setMinutes = (m: number) => {
    const v = Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, Math.round(m / SLIDER_STEP) * SLIDER_STEP));
    if (state.mode === "countdown") updateProfile({ countdownMinutes: v });
    else updateProfile({ pomodoro: { ...data.profile.pomodoro, focusMinutes: v } });
  };
  const tierSeconds = state.mode === "stopwatch" ? f.elapsed / 1000 : idle ? minutes * 60 : (state.targetMs ?? minutes * 60_000) / 1000;
  const tier = treeTier(Math.max(tierSeconds, MIN_PLANT_SECONDS));
  const tierInfo = TREE_TIERS[tier];
  const stage = !isFocus ? tierInfo.stage : idle ? tierInfo.stage : (Math.min(tierInfo.stage, stageFromProgress(growth)) as 0 | 1 | 2 | 3);
  const phaseLabel = !isFocus
    ? state.phase === "long"
      ? "Nghỉ dài"
      : "Nghỉ ngắn"
    : state.mode === "pomodoro"
      ? `Phiên ${(state.cycle % data.profile.pomodoro.sessionsBeforeLongBreak) + 1}/${data.profile.pomodoro.sessionsBeforeLongBreak}`
      : MODE_LABEL[state.mode];

  const onStop = () => {
    if (state.mode !== "stopwatch" && isFocus && f.elapsed > 60_000) setConfirmStop(true);
    else f.finish();
  };


  return (
    <div
      ref={ref}
      className={cn("flex flex-col items-center", full && "justify-center bg-bg p-8")}
    >
      {!compact && (
        <Segmented<TimerMode>
          value={state.mode}
          onChange={(m) => f.setMode(m)}
          options={(["pomodoro", "countdown", "stopwatch"] as TimerMode[]).map((m) => ({ value: m, label: MODE_LABEL[m] }))}
          className={cn(!idle && "pointer-events-none opacity-60")}
        />
      )}
      {compact && (
        <div className="mb-1 flex items-center gap-1">
          {(["pomodoro", "countdown", "stopwatch"] as TimerMode[]).map((m) => (
            <button
              key={m}
              disabled={!idle}
              onClick={() => f.setMode(m)}
              className={cn(compact ? "rounded-full px-3 py-1.5 text-sm" : "rounded-full px-2.5 py-1 text-xs", state.mode === m ? "bg-secondary font-medium text-secondary-fg" : "text-muted-fg hover:text-fg disabled:opacity-50")}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      )}

      <div className={cn("flex flex-col items-center", compact ? "my-3" : "mt-8 mb-2")}>
        <div className={cn("flex items-end justify-center", compact ? "h-28" : "h-52")}>
          <div className="origin-bottom transition-transform duration-500" style={{ transform: `scale(${0.78 + tierInfo.scale * 0.22})` }}>
            <Plant species={state.seed} stage={stage} className={compact ? "size-28" : "size-52"} />
          </div>
        </div>
        <p
          className={cn("tabular leading-none font-semibold tracking-tight", compact ? "mt-3 text-6xl" : "mt-10 text-[88px] sm:text-[112px]")}
          style={skin && isFocus ? { color: skin } : undefined}
        >
          {formatClock(shown / 1000)}
        </p>
        <p className={cn("text-muted-fg", compact ? "mt-2 text-sm" : "mt-4 text-[15px]")}>
          {phaseLabel}
          {isFocus && !idle && ` · ${STAGE_LABEL[stage]}`}
        </p>
      </div>

      {!compact && state.mode !== "stopwatch" && isFocus && (
        <div className={cn("mt-6 mb-8 w-full max-w-md", !canAdjust && "opacity-60")}>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Giảm 5 phút"
              disabled={!canAdjust || minutes <= SLIDER_MIN}
              onClick={() => setMinutes(minutes - SLIDER_STEP)}
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-lg font-bold hover:bg-card-muted disabled:opacity-40"
            >
              −
            </button>
            <input
              type="range"
              min={SLIDER_MIN}
              max={SLIDER_MAX}
              step={SLIDER_STEP}
              value={Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, minutes))}
              disabled={!canAdjust}
              onChange={(e) => setMinutes(Number(e.target.value))}
              aria-label="Thời lượng phiên tập trung (phút)"
              className="pm-range flex-1"
              style={{ ["--pm-range-fill" as string]: `${((Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, minutes)) - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100}%` }}
            />
            <button
              type="button"
              aria-label="Tăng 5 phút"
              disabled={!canAdjust || minutes >= SLIDER_MAX}
              onClick={() => setMinutes(minutes + SLIDER_STEP)}
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-lg font-bold hover:bg-card-muted disabled:opacity-40"
            >
              +
            </button>
          </div>
          <div className="mt-2 flex justify-between px-12 text-xs text-muted-fg">
            <span>{SLIDER_MIN} phút</span>
            <span>{SLIDER_MAX} phút</span>
          </div>
          <div className="mt-3 flex justify-center gap-1.5">
            {TREE_TIERS.map((t, i) => (
              <span
                key={t.label}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  i === tier ? "bg-primary-strong text-primary-fg" : "bg-card-muted text-muted-fg",
                )}
                title={t.range}
              >
                {t.label}
                <span className="hidden sm:inline"> · {t.range}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2">
        {idle && (
          <Button size={compact ? "md" : "lg"} onClick={f.start} className="min-w-36">
            <Play /> {isFocus ? "Bắt đầu" : "Bắt đầu nghỉ"}
          </Button>
        )}
        {state.status === "running" && (
          <Button size={compact ? "md" : "lg"} variant="secondary" onClick={f.pause} className="min-w-32">
            <Pause /> Tạm dừng
          </Button>
        )}
        {state.status === "paused" && (
          <Button size={compact ? "md" : "lg"} onClick={f.resume} className="min-w-32">
            <Play /> Tiếp tục
          </Button>
        )}
        {!idle && isFocus && (
          <Button size={compact ? "md" : "lg"} variant="outline" onClick={onStop} aria-label="Kết thúc">
            <Square /> {!compact && "Kết thúc"}
          </Button>
        )}
        {!isFocus && (
          <Button size={compact ? "md" : "lg"} variant="outline" onClick={f.skipBreak}>
            <SkipForward /> Bỏ qua nghỉ
          </Button>
        )}
        {state.status === "paused" && (
          <Button size={compact ? "icon" : "lg"} variant="ghost" onClick={f.reset} aria-label="Đặt lại" title="Đặt lại (không ghi nhận)">
            <RotateCcw />
          </Button>
        )}
        {!compact && (
          <>
            <Button size="icon" variant="ghost" onClick={() => setSettings(true)} aria-label="Tùy chỉnh đồng hồ" title="Tùy chỉnh">
              <Settings2 />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Toàn màn hình"
              title="Toàn màn hình"
              onClick={() => (document.fullscreenElement ? document.exitFullscreen() : ref.current?.requestFullscreen?.())}
            >
              {full ? <Minimize2 /> : <Maximize2 />}
            </Button>
          </>
        )}
      </div>

      {compact ? (
        <p className="mt-3 max-w-full truncate text-center text-xs text-muted-fg">
          {task ? `Đang làm: ${task.title}` : state.subject ? `Môn: ${state.subject}` : <Link href="/focus" className="hover:text-fg">Chọn nhiệm vụ, hạt giống & âm thanh →</Link>}
        </p>
      ) : (
        <div className={cn("mt-6 grid w-full max-w-xl gap-3 sm:grid-cols-2", full && "hidden")}>
          <Field label="Nhiệm vụ">
            <Select value={state.taskId ?? ""} onChange={(e) => f.configure({ taskId: e.target.value || null })}>
              <option value="">— Không chọn —</option>
              {openTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Môn học / dự án">
            <Select value={state.subject} onChange={(e) => f.configure({ subject: e.target.value })}>
              <option value="">— Không chọn —</option>
              {data.profile.subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-medium text-muted-fg">Hạt giống sẽ trồng {!idle && "(đổi được khi chưa bắt đầu)"}</p>
            <div className="flex flex-wrap gap-2">
              {seeds.map((s) => (
                <button
                  key={s.id}
                  disabled={!idle}
                  onClick={() => f.configure({ seed: s.id })}
                  className={cn(
                    "flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm transition-colors disabled:opacity-50",
                    state.seed === s.id ? "border-primary bg-secondary text-secondary-fg" : "border-border hover:bg-card-muted",
                  )}
                >
                  <Plant species={s.id} stage={3} ground={false} className="size-7" />
                  {s.name}
                </button>
              ))}
              {seeds.length < SPECIES.length && (
                <Link href="/shop" className="flex items-center rounded-full border border-dashed border-border-strong px-3 py-1 text-sm text-muted-fg hover:text-fg">
                  + Thêm hạt giống
                </Link>
              )}
            </div>
          </div>
          {task && task.status !== "done" && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Checkbox checked={false} onChange={() => setTaskStatus(task, "done")} />
              Đánh dấu “{task.title}” đã hoàn thành
            </label>
          )}
        </div>
      )}

      <FocusSettingsDialog open={settings} onClose={() => setSettings(false)} />
      <ConfirmDialog
        open={confirmStop}
        onClose={() => setConfirmStop(false)}
        onConfirm={f.finish}
        title="Kết thúc phiên sớm?"
        message="Thời gian đã tập trung vẫn được ghi nhận, nhưng cây sẽ không lớn được và bạn sẽ không nhận xu cho phiên này."
        confirmLabel="Kết thúc"
      />
    </div>
  );
}
