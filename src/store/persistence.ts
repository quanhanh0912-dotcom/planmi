// Lớp lưu trữ: chế độ khách (localStorage) và tài khoản (Supabase/PostgreSQL).
// Store chỉ làm việc với interface Persistence nên có thể đổi backend dễ dàng.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { CollectionName, DataState, Profile } from "@/lib/types";
import { defaultProfile, emptyState } from "@/lib/defaults";

export type ChangeOp =
  | { type: "upsert"; coll: CollectionName; item: { id: string } }
  | { type: "remove"; coll: CollectionName; id: string }
  | { type: "profile"; profile: Profile }
  | { type: "bulk"; state: DataState };

export interface RemoteChange {
  type: "upsert" | "remove" | "profile" | "reload";
  coll?: CollectionName;
  item?: { id: string };
  id?: string;
  profile?: Profile;
  state?: DataState;
}

export interface Persistence {
  kind: "guest" | "account";
  load(): Promise<DataState>;
  apply(op: ChangeOp, next: DataState): Promise<void>;
  subscribe(cb: (c: RemoteChange) => void): () => void;
}

export const COLLECTIONS: CollectionName[] = ["goals", "tasks", "events", "dayNotes", "reviews", "focusSessions", "habits", "habitLogs", "library", "notes", "purchases", "gardenSpots", "prefs", "coinAdjustments"];
/** Bảng của Phase 2: nếu chưa chạy migration 0002 thì coi như rỗng thay vì lỗi toàn bộ */
const OPTIONAL: CollectionName[] = ["habits", "habitLogs", "notes", "library", "purchases", "gardenSpots", "prefs", "coinAdjustments"];
/** Chỉ đọc: người dùng không tự ghi được (admin ghi qua hàm máy chủ) */
export const READONLY: CollectionName[] = ["coinAdjustments"];

// ---------------- Khách ----------------

export const GUEST_KEY = "planmi:guest:v1";

export function readGuestState(): DataState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(GUEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DataState>;
    const base = emptyState();
    return {
      ...base,
      ...parsed,
      profile: { ...defaultProfile(), ...(parsed.profile ?? {}), pomodoro: { ...defaultProfile().pomodoro, ...(parsed.profile?.pomodoro ?? {}) } },
    } as DataState;
  } catch {
    return null;
  }
}

export function guestHasData(s: DataState | null) {
  if (!s) return false;
  return COLLECTIONS.some((c) => s[c].length > 0);
}

export class GuestPersistence implements Persistence {
  kind = "guest" as const;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending: DataState | null = null;

  async load() {
    return readGuestState() ?? emptyState();
  }

  async apply(_op: ChangeOp, next: DataState) {
    this.pending = next;
    if (this.timer) clearTimeout(this.timer);
    // Ghi gần như ngay lập tức để không mất dữ liệu khi tải lại trang
    this.timer = setTimeout(() => this.flush(), 50);
  }

  flush() {
    if (!this.pending) return;
    try {
      window.localStorage.setItem(GUEST_KEY, JSON.stringify(this.pending));
    } catch (e) {
      console.error("Không thể lưu dữ liệu", e);
    }
    this.pending = null;
  }

  subscribe(cb: (c: RemoteChange) => void) {
    // Đồng bộ giữa các tab trên cùng trình duyệt
    const onStorage = (e: StorageEvent) => {
      if (e.key !== GUEST_KEY) return;
      const s = readGuestState();
      if (s) cb({ type: "reload", state: s });
    };
    const onUnload = () => this.flush();
    window.addEventListener("storage", onStorage);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("beforeunload", onUnload);
    };
  }
}

// ---------------- Supabase ----------------

const TABLE: Record<CollectionName, string> = {
  goals: "goals",
  tasks: "tasks",
  events: "calendar_events",
  dayNotes: "day_notes",
  reviews: "plan_reviews",
  focusSessions: "focus_sessions",
  habits: "habits",
  habitLogs: "habit_logs",
  notes: "notes",
  library: "library_items",
  purchases: "purchases",
  gardenSpots: "garden_spots",
  prefs: "user_prefs",
  coinAdjustments: "coin_adjustments",
};

const TABLE_TO_COLL = Object.fromEntries(Object.entries(TABLE).map(([k, v]) => [v, k])) as Record<string, CollectionName>;

// "end" là từ khóa SQL nên lưu thành starts_at / ends_at
const KEY_TO_COL: Record<string, string> = { start: "starts_at", end: "ends_at" };
const COL_TO_KEY: Record<string, string> = { starts_at: "start", ends_at: "end" };
const toSnake = (s: string) => KEY_TO_COL[s] ?? s.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());
const toCamel = (s: string) => COL_TO_KEY[s] ?? s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function toRow(obj: object, userId: string) {
  const row: Record<string, unknown> = { user_id: userId };
  for (const [k, v] of Object.entries(obj)) row[toSnake(k)] = v;
  return row;
}

function fromRow<T>(row: Record<string, unknown>): T {
  const obj: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (k === "user_id") continue;
    obj[toCamel(k)] = v;
  }
  return obj as T;
}

function isMissingTable(e: { code?: string; message?: string }) {
  return e.code === "42P01" || e.code === "PGRST205" || /does not exist|could not find the table/i.test(e.message ?? "");
}

export class SupabasePersistence implements Persistence {
  kind = "account" as const;
  /** Bảng chưa tồn tại trên Supabase (cần chạy migration mới) */
  missingTables: string[] = [];
  constructor(
    private sb: SupabaseClient,
    private userId: string,
    private onError: (msg: string) => void,
  ) {}

  async load(): Promise<DataState> {
    const state = emptyState();
    const results = await Promise.all(
      COLLECTIONS.map((c) => this.sb.from(TABLE[c]).select("*").eq("user_id", this.userId)),
    );
    this.missingTables = [];
    results.forEach((r, i) => {
      if (r.error && OPTIONAL.includes(COLLECTIONS[i]) && isMissingTable(r.error)) {
        this.missingTables.push(TABLE[COLLECTIONS[i]]);
        return;
      }
      if (r.error) throw r.error;
      (state[COLLECTIONS[i]] as unknown[]) = (r.data ?? []).map((row) => fromRow(row));
    });
    const prof = await this.sb.from("profiles").select("*").eq("id", this.userId).maybeSingle();
    if (prof.error) throw prof.error;
    if (prof.data) {
      const p = fromRow<Partial<Profile> & { id?: string }>(prof.data);
      delete p.id;
      state.profile = { ...defaultProfile(), ...p, pomodoro: { ...defaultProfile().pomodoro, ...(p.pomodoro ?? {}) } };
    }
    return state;
  }

  private queue: Promise<void> = Promise.resolve();

  /** Ghi tuần tự để giữ đúng thứ tự (ví dụ tạo mục tiêu trước rồi mới tạo nhiệm vụ liên kết) */
  apply(op: ChangeOp) {
    this.queue = this.queue.then(() => this.applyNow(op));
    return this.queue;
  }

  private async applyNow(op: ChangeOp) {
    try {
      if ((op.type === "upsert" || op.type === "remove") && READONLY.includes(op.coll)) return;
      if (op.type === "upsert") {
        // Phiên tập trung là bất biến: chỉ thêm mới, bỏ qua nếu đã tồn tại (chống ghi trùng)
        const { error } =
          op.coll === "focusSessions" || op.coll === "purchases"
            ? await this.sb.from(TABLE[op.coll]).upsert(toRow(op.item, this.userId), { ignoreDuplicates: true })
            : await this.sb.from(TABLE[op.coll]).upsert(toRow(op.item, this.userId));
        if (error) throw error;
      } else if (op.type === "remove") {
        const { error } = await this.sb.from(TABLE[op.coll]).delete().eq("id", op.id).eq("user_id", this.userId);
        if (error) throw error;
      } else if (op.type === "profile") {
        const row = toRow(op.profile, this.userId);
        delete row.user_id;
        const { error } = await this.sb.from("profiles").upsert({ ...row, id: this.userId });
        if (error) throw error;
      } else if (op.type === "bulk") {
        for (const c of COLLECTIONS) {
          if (this.missingTables.includes(TABLE[c]) || READONLY.includes(c)) continue;
          const rows = op.state[c].map((it) => toRow(it, this.userId));
          if (rows.length) {
            const { error } = await this.sb.from(TABLE[c]).upsert(rows, c === "focusSessions" || c === "purchases" ? { ignoreDuplicates: true } : undefined);
            if (error) throw error;
          }
        }
        const prow = toRow(op.state.profile, this.userId);
        delete prow.user_id;
        await this.sb.from("profiles").upsert({ ...prow, id: this.userId });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : (e as { message?: string })?.message ?? String(e);
      console.error("Supabase error", e);
      this.onError(msg);
    }
  }

  subscribe(cb: (c: RemoteChange) => void) {
    const channel = this.sb.channel(`planmi-sync-${this.userId}`);
    for (const table of Object.values(TABLE)) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `user_id=eq.${this.userId}` },
        (payload) => {
          const coll = TABLE_TO_COLL[table];
          if (payload.eventType === "DELETE") {
            const id = (payload.old as { id?: string })?.id;
            if (id) cb({ type: "remove", coll, id });
          } else {
            cb({ type: "upsert", coll, item: fromRow(payload.new as Record<string, unknown>) });
          }
        },
      );
    }
    channel.on("postgres_changes", { event: "*", schema: "public", table: "profiles", filter: `id=eq.${this.userId}` }, (payload) => {
      if (payload.eventType === "DELETE") return;
      const p = fromRow<Profile & { id?: string }>(payload.new as Record<string, unknown>);
      delete p.id;
      cb({ type: "profile", profile: p });
    });
    channel.subscribe();

    // Khi quay lại tab, tải lại để chắc chắn đồng bộ
    const onFocus = async () => {
      try {
        cb({ type: "reload", state: await this.load() });
      } catch {
        /* bỏ qua */
      }
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      this.sb.removeChannel(channel);
    };
  }
}
