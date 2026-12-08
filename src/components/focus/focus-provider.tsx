"use client";

// Bộ máy đồng hồ tập trung toàn cục.
// - Trạng thái lưu trong localStorage theo mốc thời gian tuyệt đối (epoch ms), nên
//   đồng hồ vẫn đúng khi chuyển tab, tải lại trang hoặc mở nhiều tab.
// - Mỗi phiên tập trung có một id duy nhất → không bao giờ ghi nhận trùng.
// - Thời gian nghỉ không được cộng vào thời gian học.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { FocusSession, TimerMode } from "@/lib/types";
import { coinsForSession, MAX_SESSION_SECONDS, MIN_PLANT_SECONDS } from "@/lib/logic";
import { dateKey, formatClock, nowISO, uid } from "@/lib/utils";
import { playChime, unlockAudio } from "@/lib/audio";
import { useStore } from "@/store/store";
import { useToast } from "@/components/ui/toast";

export type Phase = "focus" | "short" | "long";
export type Status = "idle" | "running" | "paused";

export interface TimerState {
  mode: TimerMode;
  phase: Phase;
  status: Status;
  segmentStart: number | null;
  accumulated: number;
  sessionStartedAt: number | null;
  targetMs: number | null;
  cycle: number;
  sessionId: string;
  taskId: string | null;
  subject: string;
  seed: string;
}

const KEY = "planmi:timer:v1";

function initial(): TimerState {
  return {
    mode: "pomodoro",
    phase: "focus",
    status: "idle",
    segmentStart: null,
    accumulated: 0,
    sessionStartedAt: null,
    targetMs: null,
    cycle: 0,
    sessionId: uid(),
    taskId: null,
    subject: "",
    seed: "oak",
  };
}

function load(): TimerState {
  if (typeof window === "undefined") return initial();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s: TimerState = { ...initial(), ...JSON.parse(raw) };
      // Chế độ Đếm ngược đã bỏ: chuyển về Pomodoro nếu đang không chạy
      if (s.mode === "countdown" && s.status === "idle") return { ...s, mode: "pomodoro", phase: "focus", targetMs: null };
      return s;
    }
  } catch {
    /* ignore */
  }
  return initial();
}

export function elapsedMs(s: TimerState, now = Date.now()) {
  return s.accumulated + (s.status === "running" && s.segmentStart ? now - s.segmentStart : 0);
}

interface FocusCtx {
  state: TimerState;
  now: number;
  elapsed: number;
  remaining: number | null;
  /** 0..1 – tiến độ phiên hiện tại */
  progress: number;
  targetFor: (mode: TimerMode, phase: Phase) => number | null;
  start: () => void;
  pause: () => void;
  resume: () => void;
  finish: () => void;
  reset: () => void;
  skipBreak: () => void;
  setMode: (m: TimerMode) => void;
  configure: (patch: Partial<Pick<TimerState, "taskId" | "subject" | "seed">>) => void;
  lastResult: FocusSession | null;
  clearResult: () => void;
}

const Ctx = createContext<FocusCtx | null>(null);

export function useFocus() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFocus outside FocusProvider");
  return v;
}

export function FocusProvider({ children }: { children: ReactNode }) {
  const { data, addFocusSession, tz, ready } = useStore();
  const toast = useToast();
  const [state, setState] = useState<TimerState>(initial);
  const stateRef = useRef(state);
  const [now, setNow] = useState(() => Date.now());
  const [lastResult, setLastResult] = useState<FocusSession | null>(null);
  const [loaded, setLoaded] = useState(false);
  const profileRef = useRef(data.profile);
  useEffect(() => {
    profileRef.current = data.profile;
  }, [data.profile]);

  const save = useCallback((s: TimerState) => {
    stateRef.current = s;
    setState(s);
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  }, []);

  const profile = data.profile;
  const targetFor = useCallback((mode: TimerMode, phase: Phase): number | null => {
    const p = profile;
    if (mode === "stopwatch") return null;
    if (mode === "countdown") return phase === "focus" ? p.countdownMinutes * 60_000 : null;
    if (phase === "focus") return p.pomodoro.focusMinutes * 60_000;
    if (phase === "short") return p.pomodoro.shortBreakMinutes * 60_000;
    return p.pomodoro.longBreakMinutes * 60_000;
  }, [profile]);

  // Tải trạng thái đã lưu + đồng bộ giữa các tab
  useEffect(() => {
    const s = load();
    stateRef.current = s;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(s);
    setLoaded(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) {
        const ns = load();
        stateRef.current = ns;
        setState(ns);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const notify = useCallback((title: string, body: string) => {
    if (profileRef.current.soundEnabled) playChime();
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
      try {
        new Notification(title, { body, icon: "/icon.png" });
      } catch {
        /* ignore */
      }
    }
  }, []);

  const recordFocus = useCallback(
    (s: TimerState, endAt: number, focusMs: number, completed: boolean) => {
      const focusSeconds = Math.min(Math.round(focusMs / 1000), MAX_SESSION_SECONDS);
      if (focusSeconds < 60) return null; // dưới 1 phút: không ghi nhận
      const eligible = completed && focusSeconds >= MIN_PLANT_SECONDS;
      const session: FocusSession = {
        id: s.sessionId,
        mode: s.mode,
        startedAt: new Date(s.sessionStartedAt ?? endAt - focusMs).toISOString(),
        endedAt: new Date(endAt).toISOString(),
        focusSeconds,
        plannedSeconds: s.targetMs ? Math.round(s.targetMs / 1000) : null,
        completed,
        taskId: s.taskId,
        subject: s.subject,
        seed: s.seed,
        plantedSpecies: eligible ? s.seed : null,
        coinsEarned: coinsForSession(focusSeconds, completed),
        localDate: dateKey(new Date(endAt), profileRef.current.timezone || tz),
        createdAt: nowISO(),
      };
      const added = addFocusSession(session);
      if (added) setLastResult(session);
      return session;
    },
    [addFocusSession, tz],
  );

  /** Kết thúc phase hiện tại khi hết giờ */
  const completePhase = useCallback(
    (s: TimerState, endAt: number) => {
      const p = profileRef.current;
      // Chỉ tự động chạy tiếp khi người dùng đang ở trang và phát hiện đúng lúc
      // (tránh chuỗi phiên "ma" tích lũy xu khi không có mặt).
      const onTime = Date.now() - endAt < 5000 && !document.hidden;
      if (s.phase === "focus") {
        const session = recordFocus(s, endAt, s.targetMs ?? 0, true);
        notify("Hoàn thành phiên tập trung 🌱", session?.plantedSpecies ? `+${session.coinsEarned} xu · đã trồng 1 cây` : "Làm tốt lắm!");
        if (s.mode === "pomodoro") {
          const cycle = s.cycle + 1;
          const phase: Phase = cycle % Math.max(1, p.pomodoro.sessionsBeforeLongBreak) === 0 ? "long" : "short";
          const auto = p.pomodoro.autoStartNext && onTime;
          save({
            ...s,
            phase,
            cycle,
            status: auto ? "running" : "idle",
            segmentStart: auto ? endAt : null,
            accumulated: 0,
            sessionStartedAt: null,
            targetMs: targetFor("pomodoro", phase),
            sessionId: uid(),
          });
        } else {
          save({ ...s, status: "idle", segmentStart: null, accumulated: 0, sessionStartedAt: null, sessionId: uid(), targetMs: targetFor(s.mode, "focus") });
        }
      } else {
        notify("Hết giờ nghỉ ☕", "Sẵn sàng cho phiên tiếp theo nào!");
        const auto = p.pomodoro.autoStartNext && onTime;
        save({
          ...s,
          phase: "focus",
          status: auto ? "running" : "idle",
          segmentStart: auto ? endAt : null,
          sessionStartedAt: auto ? endAt : null,
          accumulated: 0,
          targetMs: targetFor("pomodoro", "focus"),
          sessionId: uid(),
        });
      }
    },
    [notify, recordFocus, save, targetFor],
  );

  // Vòng lặp đồng hồ
  useEffect(() => {
    if (!loaded || !ready) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const s = stateRef.current;
      if (s.status !== "running" || !s.segmentStart) return;
      const el = elapsedMs(s, t);
      if (s.targetMs && el >= s.targetMs) {
        completePhase(s, s.segmentStart + (s.targetMs - s.accumulated));
      } else if (s.mode === "stopwatch" && el >= MAX_SESSION_SECONDS * 1000) {
        const endAt = s.segmentStart + (MAX_SESSION_SECONDS * 1000 - s.accumulated);
        recordFocus(s, endAt, MAX_SESSION_SECONDS * 1000, true);
        save({ ...s, status: "idle", segmentStart: null, accumulated: 0, sessionStartedAt: null, sessionId: uid() });
        toast({ kind: "info", title: "Bấm giờ tự dừng sau 4 giờ", description: "Hãy nghỉ ngơi một chút nhé!" });
      }
    };
    tick();
    const id = setInterval(tick, 250);
    const onVis = () => tick();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loaded, ready, completePhase, recordFocus, save, toast]);

  // Tiêu đề tab hiển thị thời gian
  useEffect(() => {
    const base = "Planmi";
    if (state.status === "idle") {
      document.title = base;
      return;
    }
    const el = elapsedMs(state, now);
    const shown = state.targetMs ? state.targetMs - el : el;
    const label = state.phase === "focus" ? "Tập trung" : "Nghỉ";
    document.title = `${formatClock(shown / 1000)} · ${label} – ${base}`;
  }, [state, now]);

  const start = useCallback(() => {
    unlockAudio();
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
    const s = stateRef.current;
    const t = Date.now();
    save({
      ...s,
      status: "running",
      segmentStart: t,
      accumulated: 0,
      sessionStartedAt: s.phase === "focus" ? t : null,
      targetMs: targetFor(s.mode, s.phase),
      sessionId: s.status === "idle" ? uid() : s.sessionId,
    });
  }, [save, targetFor]);

  const pause = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== "running") return;
    save({ ...s, status: "paused", accumulated: elapsedMs(s), segmentStart: null });
  }, [save]);

  const resume = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== "paused") return;
    unlockAudio();
    save({ ...s, status: "running", segmentStart: Date.now() });
  }, [save]);

  /** Kết thúc chủ động: stopwatch được ghi nhận đầy đủ; pomodoro/countdown kết thúc sớm không được trồng cây */
  const finish = useCallback(() => {
    const s = stateRef.current;
    if (s.status === "idle") return;
    const t = Date.now();
    const el = elapsedMs(s, t);
    if (s.phase === "focus") {
      const completed = s.mode === "stopwatch";
      const session = recordFocus(s, t, el, completed);
      if (session) {
        toast(
          session.plantedSpecies
            ? { kind: "success", title: `Đã ghi nhận ${Math.round(session.focusSeconds / 60)} phút`, description: `+${session.coinsEarned} xu · đã trồng 1 cây` }
            : {
                kind: "info",
                title: `Đã ghi nhận ${Math.round(session.focusSeconds / 60)} phút tập trung`,
                description: completed ? "Phiên dưới 5 phút nên chưa trồng được cây." : "Phiên kết thúc sớm nên cây không lớn được.",
              },
        );
      }
    }
    save({
      ...s,
      phase: "focus",
      status: "idle",
      segmentStart: null,
      accumulated: 0,
      sessionStartedAt: null,
      targetMs: targetFor(s.mode, "focus"),
      sessionId: uid(),
    });
  }, [recordFocus, save, targetFor, toast]);

  const reset = useCallback(() => {
    const s = stateRef.current;
    save({ ...s, status: "idle", segmentStart: null, accumulated: 0, sessionStartedAt: null, targetMs: targetFor(s.mode, s.phase), sessionId: uid() });
  }, [save, targetFor]);

  const skipBreak = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === "focus") return;
    save({ ...s, phase: "focus", status: "idle", segmentStart: null, accumulated: 0, sessionStartedAt: null, targetMs: targetFor(s.mode, "focus"), sessionId: uid() });
  }, [save, targetFor]);

  const setMode = useCallback(
    (m: TimerMode) => {
      const s = stateRef.current;
      if (s.status !== "idle") return;
      save({ ...s, mode: m, phase: "focus", cycle: 0, targetMs: targetFor(m, "focus") });
    },
    [save, targetFor],
  );

  const configure = useCallback(
    (patch: Partial<Pick<TimerState, "taskId" | "subject" | "seed">>) => {
      save({ ...stateRef.current, ...patch });
    },
    [save],
  );

  const elapsed = elapsedMs(state, now);
  const target = state.status === "idle" ? targetFor(state.mode, state.phase) : state.targetMs;
  const remaining = target != null ? Math.max(0, target - elapsed) : null;
  const progress = target ? Math.min(1, elapsed / target) : Math.min(1, elapsed / (60 * 60_000));

  const value = useMemo<FocusCtx>(
    () => ({
      state,
      now,
      elapsed,
      remaining,
      progress,
      targetFor,
      start,
      pause,
      resume,
      finish,
      reset,
      skipBreak,
      setMode,
      configure,
      lastResult,
      clearResult: () => setLastResult(null),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, now, data.profile, lastResult],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
