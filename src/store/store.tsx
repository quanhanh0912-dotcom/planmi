"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import type { CollectionName, DataState, Entity, FocusSession, Profile, Task, TaskStatus } from "@/lib/types";
import { emptyState } from "@/lib/defaults";
import {
  computeCoins,
  computeGoalProgress,
  computeStreak,
  focusSecondsByDay,
  type CoinBreakdown,
  type GoalProgressInfo,
  type StreakInfo,
} from "@/lib/logic";
import { dateKey, nextOccurrence, nowISO, parseDay, toDayKey, uid } from "@/lib/utils";
import { getSupabase, supabaseConfigured } from "@/lib/supabase";
import { useToast } from "@/components/ui/toast";
import {
  GUEST_KEY,
  GuestPersistence,
  SupabasePersistence,
  guestHasData,
  readGuestState,
  type ChangeOp,
  type Persistence,
  type RemoteChange,
} from "./persistence";

export interface AppUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

interface Derived {
  progress: Map<string, GoalProgressInfo>;
  streak: StreakInfo;
  coins: CoinBreakdown;
  focusByDay: Map<string, number>;
  totalFocusSeconds: number;
  treeCount: number;
}

interface StoreValue {
  ready: boolean;
  mode: "guest" | "account";
  user: AppUser | null;
  data: DataState;
  today: string;
  tz: string;
  derived: Derived;
  upsert: <K extends CollectionName>(coll: K, item: Entity<K>) => void;
  remove: (coll: CollectionName, id: string) => void;
  updateProfile: (patch: Partial<Profile>) => void;
  setTaskStatus: (task: Task, status: TaskStatus) => void;
  addFocusSession: (s: FocusSession) => boolean;
  signOut: () => Promise<void>;
  displayName: string;
}

const StoreCtx = createContext<StoreValue | null>(null);

export function useStore() {
  const v = useContext(StoreCtx);
  if (!v) throw new Error("useStore must be used inside StoreProvider");
  return v;
}

function toAppUser(u: User): AppUser {
  const meta = (u.user_metadata ?? {}) as Record<string, string | undefined>;
  return {
    id: u.id,
    email: u.email ?? "",
    name: meta.full_name || meta.name || meta.display_name || (u.email ?? "").split("@")[0],
    avatarUrl: meta.avatar_url || meta.picture || null,
  };
}

function applyTheme(theme: Profile["theme"]) {
  if (typeof window === "undefined") return;
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  window.localStorage.setItem("planmi:theme", theme);
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [data, setData] = useState<DataState>(emptyState);
  const dataRef = useRef(data);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const persistRef = useRef<Persistence | null>(null);
  const [mode, setMode] = useState<"guest" | "account">("guest");
  const [now, setNow] = useState(() => Date.now());

  // Cập nhật "hôm nay" khi qua nửa đêm
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const commit = useCallback((next: DataState, op: ChangeOp | null) => {
    dataRef.current = next;
    setData(next);
    if (op) void persistRef.current?.apply(op, next);
  }, []);

  const onRemote = useCallback(
    (c: RemoteChange) => {
      const cur = dataRef.current;
      if (c.type === "reload" && c.state) {
        commit(c.state, null);
      } else if (c.type === "profile" && c.profile) {
        commit({ ...cur, profile: { ...cur.profile, ...c.profile } }, null);
      } else if (c.type === "upsert" && c.coll && c.item) {
        const list = cur[c.coll] as { id: string }[];
        const exists = list.some((x) => x.id === c.item!.id);
        const next = exists ? list.map((x) => (x.id === c.item!.id ? c.item! : x)) : [...list, c.item];
        commit({ ...cur, [c.coll]: next } as DataState, null);
      } else if (c.type === "remove" && c.coll && c.id) {
        commit({ ...cur, [c.coll]: (cur[c.coll] as { id: string }[]).filter((x) => x.id !== c.id) } as DataState, null);
      }
    },
    [commit],
  );

  // Khởi tạo: xác định khách hay tài khoản, tải dữ liệu
  useEffect(() => {
    let unsubData: (() => void) | null = null;
    let cancelled = false;

    async function activate(u: User | null) {
      unsubData?.();
      unsubData = null;
      const sb = getSupabase();
      let p: Persistence;
      if (u && sb) {
        p = new SupabasePersistence(sb, u.id, (msg) =>
          toast({ kind: "error", title: "Không thể đồng bộ dữ liệu", description: msg }),
        );
        setUser(toAppUser(u));
        setMode("account");
      } else {
        p = new GuestPersistence();
        setUser(null);
        setMode("guest");
      }
      persistRef.current = p;
      let state: DataState;
      try {
        state = await p.load();
      } catch (e) {
        const msg = (e as { message?: string })?.message ?? String(e);
        toast({ kind: "error", title: "Không tải được dữ liệu tài khoản", description: msg });
        state = emptyState();
      }
      // Chuyển dữ liệu dùng thử sang tài khoản mới
      if (p.kind === "account") {
        const guest = readGuestState();
        if (guest && guestHasData(guest) && !guestHasData(state)) {
          const merged: DataState = { ...guest, profile: { ...guest.profile, displayName: state.profile.displayName || guest.profile.displayName } };
          await p.apply({ type: "bulk", state: merged }, merged);
          window.localStorage.removeItem(GUEST_KEY);
          state = merged;
          toast({ kind: "success", title: "Đã lưu tiến trình dùng thử vào tài khoản của bạn" });
        }
        if (!state.profile.displayName && u) {
          state = { ...state, profile: { ...state.profile, displayName: toAppUser(u).name } };
        }
      }
      if (cancelled) return;
      dataRef.current = state;
      setData(state);
      applyTheme(state.profile.theme);
      setReady(true);
      unsubData = p.subscribe(onRemote);
    }

    const sb = getSupabase();
    if (!sb) {
      void activate(null);
      return () => {
        cancelled = true;
        unsubData?.();
      };
    }
    let currentUserId: string | null | undefined = undefined;
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      const id = u?.id ?? null;
      if (id === currentUserId) {
        if (u) setUser(toAppUser(u));
        return;
      }
      currentUserId = id;
      setReady(false);
      // Không gọi API Supabase đồng bộ bên trong callback (tránh deadlock)
      setTimeout(() => void activate(u), 0);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
      unsubData?.();
    };
  }, [onRemote, toast]);

  // Theo dõi chế độ sáng/tối của hệ thống
  useEffect(() => {
    if (data.profile.theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const h = () => applyTheme("system");
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [data.profile.theme]);

  const upsert = useCallback(
    <K extends CollectionName>(coll: K, item: Entity<K>) => {
      const cur = dataRef.current;
      const stamped = "updatedAt" in item ? { ...item, updatedAt: nowISO() } : item;
      const list = cur[coll] as Entity<K>[];
      const exists = list.some((x) => x.id === item.id);
      const nextList = exists ? list.map((x) => (x.id === item.id ? stamped : x)) : [...list, stamped];
      commit({ ...cur, [coll]: nextList } as DataState, { type: "upsert", coll, item: stamped });
    },
    [commit],
  );

  const remove = useCallback(
    (coll: CollectionName, id: string) => {
      const cur = dataRef.current;
      let next = { ...cur, [coll]: (cur[coll] as { id: string }[]).filter((x) => x.id !== id) } as DataState;
      const ops: ChangeOp[] = [{ type: "remove", coll, id }];
      // Gỡ liên kết phụ thuộc
      if (coll === "goals") {
        const tasks = next.tasks.map((t) => (t.goalId === id ? { ...t, goalId: null, updatedAt: nowISO() } : t));
        const goals = next.goals.map((g) => (g.parentId === id ? { ...g, parentId: null, updatedAt: nowISO() } : g));
        tasks.filter((t, i) => t !== next.tasks[i]).forEach((t) => ops.push({ type: "upsert", coll: "tasks", item: t }));
        goals.filter((g, i) => g !== next.goals[i]).forEach((g) => ops.push({ type: "upsert", coll: "goals", item: g }));
        next = { ...next, tasks, goals };
      }
      dataRef.current = next;
      setData(next);
      for (const op of ops) void persistRef.current?.apply(op, next);
    },
    [],
  );

  const updateProfile = useCallback(
    (patch: Partial<Profile>) => {
      const cur = dataRef.current;
      const profile = { ...cur.profile, ...patch, updatedAt: nowISO() };
      if (patch.theme) applyTheme(patch.theme);
      commit({ ...cur, profile }, { type: "profile", profile });
    },
    [commit],
  );

  const setTaskStatus = useCallback(
    (task: Task, status: TaskStatus) => {
      const cur = dataRef.current.tasks.find((t) => t.id === task.id) ?? task;
      const becameDone = status === "done" && cur.status !== "done";
      upsert("tasks", {
        ...cur,
        status,
        completedAt: status === "done" ? (cur.completedAt ?? nowISO()) : null,
      });
      // Nhiệm vụ lặp lại: tạo lần tiếp theo khi hoàn thành
      if (becameDone && cur.recurrence !== "none") {
        const base = cur.dueDate ?? cur.startDate ?? dateKey(new Date(), dataRef.current.profile.timezone);
        const nextDue = toDayKey(nextOccurrence(parseDay(base), cur.recurrence));
        const shift = parseDay(nextDue).getTime() - parseDay(base).getTime();
        const exists = dataRef.current.tasks.some(
          (t) => t.title === cur.title && t.dueDate === nextDue && t.recurrence === cur.recurrence && t.id !== cur.id,
        );
        if (!exists) {
          const t = nowISO();
          upsert("tasks", {
            ...cur,
            id: uid(),
            status: "todo",
            completedAt: null,
            manualMinutes: 0,
            subtasks: cur.subtasks.map((s) => ({ ...s, id: uid(), done: false })),
            startDate: cur.startDate ? toDayKey(new Date(parseDay(cur.startDate).getTime() + shift)) : null,
            dueDate: cur.dueDate ? nextDue : null,
            scheduledStart: cur.scheduledStart ? new Date(new Date(cur.scheduledStart).getTime() + shift).toISOString() : null,
            scheduledEnd: cur.scheduledEnd ? new Date(new Date(cur.scheduledEnd).getTime() + shift).toISOString() : null,
            sortOrder: Date.now(),
            createdAt: t,
            updatedAt: t,
          });
        }
      }
    },
    [upsert],
  );

  const addFocusSession = useCallback(
    (s: FocusSession) => {
      // Không ghi trùng một phiên (ví dụ khi hai tab cùng kết thúc một phiên)
      if (dataRef.current.focusSessions.some((x) => x.id === s.id)) return false;
      upsert("focusSessions", s);
      return true;
    },
    [upsert],
  );

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
  }, []);

  const tz = data.profile.timezone;
  const today = useMemo(() => dateKey(new Date(now), tz), [now, tz]);

  const derived = useMemo<Derived>(() => {
    const progress = computeGoalProgress(data.goals, data.tasks);
    const focusByDay = focusSecondsByDay(data.focusSessions);
    const streak = computeStreak(focusByDay, today);
    const coins = computeCoins(data, progress, streak);
    return {
      progress,
      focusByDay,
      streak,
      coins,
      totalFocusSeconds: data.focusSessions.reduce((a, s) => a + s.focusSeconds, 0),
      treeCount: data.focusSessions.filter((s) => s.plantedSpecies).length,
    };
  }, [data, today]);

  const displayName = data.profile.displayName || user?.name || "";

  const value: StoreValue = {
    ready,
    mode,
    user,
    data,
    today,
    tz,
    derived,
    upsert,
    remove,
    updateProfile,
    setTaskStatus,
    addFocusSession,
    signOut,
    displayName,
  };

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export { supabaseConfigured };
