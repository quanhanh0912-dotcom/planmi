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
import { deleteFile, migrateGuestFiles } from "@/lib/files";
import { computeAchievements, type AchievementState } from "@/lib/achievements";
import { getItem, inSeason, PREF_DEFAULTS, type PrefKey } from "@/lib/shop";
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
  /** true khi người dùng tự tải ảnh đại diện lên (ưu tiên hơn avatar mua trong Cửa hàng) */
  photoUploaded: boolean;
}

interface Derived {
  progress: Map<string, GoalProgressInfo>;
  streak: StreakInfo;
  coins: CoinBreakdown;
  focusByDay: Map<string, number>;
  totalFocusSeconds: number;
  treeCount: number;
  achievements: AchievementState[];
  /** Xu kiếm được (phiên tập trung + mục tiêu + streak + thành tựu) */
  earned: number;
  achievementCoins: number;
  /** Xu admin cộng / trừ */
  adjusted: number;
  spent: number;
  balance: number;
  /** Id vật phẩm đã sở hữu */
  owned: Set<string>;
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
  buy: (itemId: string) => { ok: true } | { ok: false; reason: string };
  pref: (key: PrefKey) => string;
  setPref: (key: PrefKey, value: string) => void;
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
    avatarUrl: meta.planmi_avatar || meta.avatar_url || meta.picture || null,
    photoUploaded: Boolean(meta.planmi_avatar),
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
          toast({
            kind: "error",
            title: "Không thể đồng bộ dữ liệu",
            description: /permission denied/i.test(msg)
              ? "Supabase chưa cấp quyền cho bảng. Chạy supabase/migrations/0005_grants.sql trong SQL Editor rồi tải lại trang."
              : msg,
          }),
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
        if (guest && guestHasData(guest) && !guestHasData(state) && u) {
          let merged: DataState = { ...guest, profile: { ...guest.profile, displayName: state.profile.displayName || guest.profile.displayName } };
          const movedFiles = await migrateGuestFiles(merged.library, u.id);
          if (movedFiles.length) {
            const byId = new Map(movedFiles.map((x) => [x.id, x]));
            merged = { ...merged, library: merged.library.map((x) => byId.get(x.id) ?? x) };
          }
          await p.apply({ type: "bulk", state: merged }, merged);
          window.localStorage.removeItem(GUEST_KEY);
          state = merged;
          toast({ kind: "success", title: "Đã lưu tiến trình dùng thử vào tài khoản của bạn" });
        }
        if (p instanceof SupabasePersistence && p.missingTables.length) {
          toast({
            kind: "error",
            title: "Cần cập nhật cơ sở dữ liệu",
            description: `Hãy chạy các file migration mới (0002_phase2.sql, 0003_phase3.sql) trong Supabase SQL Editor. Bảng còn thiếu: ${p.missingTables.join(", ")}.`,
          });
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
        const notes = next.notes.map((n) => (n.goalId === id ? { ...n, goalId: null, updatedAt: nowISO() } : n));
        notes.filter((n, i) => n !== next.notes[i]).forEach((n) => ops.push({ type: "upsert", coll: "notes", item: n }));
        next = { ...next, tasks, goals, notes };
      }
      if (coll === "tasks") {
        const library = next.library.map((d) => (d.taskId === id ? { ...d, taskId: null, updatedAt: nowISO() } : d));
        library.filter((d, i) => d !== next.library[i]).forEach((d) => ops.push({ type: "upsert", coll: "library", item: d }));
        next = { ...next, library };
      }
      if (coll === "habits") {
        // Nhật ký của thói quen bị xóa theo (Supabase tự xóa qua khóa ngoại)
        const logs = next.habitLogs.filter((l) => l.habitId === id);
        next = { ...next, habitLogs: next.habitLogs.filter((l) => l.habitId !== id) };
        if (persistRef.current?.kind === "guest") logs.forEach((l) => ops.push({ type: "remove", coll: "habitLogs", id: l.id }));
      }
      if (coll === "library") {
        const item = cur.library.find((d) => d.id === id);
        if (item) void deleteFile(item);
        const notes = next.notes.map((n) => (n.documentId === id ? { ...n, documentId: null, updatedAt: nowISO() } : n));
        notes.filter((n, i) => n !== next.notes[i]).forEach((n) => ops.push({ type: "upsert", coll: "notes", item: n }));
        next = { ...next, notes };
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
    const achievements = computeAchievements(data, { streak, focusByDay, progress, tz: data.profile.timezone, today });
    const achievementCoins = achievements.filter((a) => a.unlocked).reduce((a, x) => a + x.reward, 0);
    const adjusted = data.coinAdjustments.reduce((a, c) => a + c.amount, 0);
    const earned = coins.total + achievementCoins + adjusted;
    const spent = data.purchases.reduce((a, p) => a + p.price, 0);
    return {
      achievements,
      achievementCoins,
      adjusted,
      earned,
      spent,
      balance: Math.max(0, earned - spent),
      owned: new Set(data.purchases.map((p) => p.itemId)),
      progress,
      focusByDay,
      streak,
      coins,
      totalFocusSeconds: data.focusSessions.reduce((a, s) => a + s.focusSeconds, 0),
      treeCount: data.focusSessions.filter((s) => s.plantedSpecies).length,
    };
  }, [data, today]);

  const displayName = data.profile.displayName || user?.name || "";

  const buy = useCallback(
    (itemId: string): { ok: true } | { ok: false; reason: string } => {
      const item = getItem(itemId);
      if (!item) return { ok: false, reason: "Vật phẩm không tồn tại" };
      if (!inSeason(item)) return { ok: false, reason: "Vật phẩm này chỉ bán theo mùa" };
      if (!item.stackable && dataRef.current.purchases.some((p) => p.itemId === itemId)) return { ok: false, reason: "Bạn đã sở hữu vật phẩm này" };
      if (derived.balance < item.price) return { ok: false, reason: `Bạn cần thêm ${item.price - derived.balance} xu` };
      upsert("purchases", { id: uid(), itemId, price: item.price, createdAt: nowISO() });
      return { ok: true };
    },
    [derived.balance, upsert],
  );

  const pref = useCallback((key: PrefKey) => data.prefs.find((p) => p.id === key)?.value ?? PREF_DEFAULTS[key], [data.prefs]);
  const setPref = useCallback((key: PrefKey, value: string) => upsert("prefs", { id: key, value, updatedAt: nowISO() }), [upsert]);

  // Thông báo khi mở khóa thành tựu mới
  const unlockedKey = derived.achievements.filter((a) => a.unlocked).map((a) => a.id).join(",");
  useEffect(() => {
    if (!ready) return;
    const key = `planmi:ach:seen:${user?.id ?? "guest"}`;
    const raw = localStorage.getItem(key);
    const now = unlockedKey ? unlockedKey.split(",") : [];
    if (raw === null) {
      localStorage.setItem(key, now.join(","));
      return;
    }
    const seen = new Set(raw ? raw.split(",") : []);
    const fresh = derived.achievements.filter((a) => a.unlocked && !seen.has(a.id));
    for (const a of fresh) toast({ kind: "success", title: `${a.icon} Mở khóa thành tựu “${a.name}”`, description: `+${a.reward} xu thưởng` });
    if (fresh.length || now.length !== seen.size) localStorage.setItem(key, now.join(","));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlockedKey, ready, user?.id]);

  // Áp dụng giao diện website đã chọn
  const siteTheme = pref("siteTheme");
  useEffect(() => {
    const v = siteTheme.replace(/^site:/, "");
    if (v && v !== "classic") document.documentElement.dataset.site = v;
    else delete document.documentElement.dataset.site;
  }, [siteTheme]);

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
    buy,
    pref,
    setPref,
  };

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export { supabaseConfigured };
