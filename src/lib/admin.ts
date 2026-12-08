// Lớp truy cập trang Quản trị. Mọi quyền được kiểm tra ở máy chủ (xem 0008_admin.sql):
// mỗi hàm admin_* đều gọi is_admin() trước, nên giao diện chỉ là lớp hiển thị.

import { useEffect, useState } from "react";
import { getSupabase } from "./supabase";

export class AdminError extends Error {
  missingSetup: boolean;
  constructor(message: string, missingSetup = false) {
    super(message);
    this.missingSetup = missingSetup;
  }
}

type Err = { code?: string; message?: string } | null;

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const sb = getSupabase();
  if (!sb) throw new AdminError("Chưa cấu hình Supabase");
  const { data, error } = (await sb.rpc(fn, args)) as { data: T; error: Err };
  if (error) {
    const msg = error.message ?? "Lỗi không xác định";
    if (error.code === "PGRST202" || error.code === "42883" || error.code === "42P01" || /could not find the function|does not exist/i.test(msg))
      throw new AdminError("Cần chạy supabase/migrations/0008_admin.sql trong Supabase SQL Editor.", true);
    throw new AdminError(msg);
  }
  return data;
}

// ---------------------------------------------------------------- Quyền admin

let cached: { uid: string; value: boolean } | null = null;
const listeners = new Set<() => void>();

export async function checkIsAdmin(uid: string): Promise<boolean> {
  if (cached?.uid === uid) return cached.value;
  let value = false;
  try {
    value = (await rpc<boolean>("is_admin")) === true;
  } catch {
    value = false;
  }
  cached = { uid, value };
  listeners.forEach((l) => l());
  return value;
}

/** null = đang kiểm tra */
export function useIsAdmin(uid: string | null | undefined): boolean | null {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners.add(l);
    if (uid) void checkIsAdmin(uid);
    return () => {
      listeners.delete(l);
    };
  }, [uid]);
  if (!uid) return false;
  return cached?.uid === uid ? cached.value : null;
}

// ---------------------------------------------------------------- Kiểu dữ liệu

export interface AdminOverview {
  users: number;
  new_users_7d: number;
  active_7d: number;
  banned: number;
  focus_seconds: number;
  focus_seconds_7d: number;
  sessions: number;
  posts: number;
  comments: number;
  open_reports: number;
  groups: number;
  rooms: number;
  coins_adjusted: number;
}

export interface AdminUser {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  banned_until: string | null;
  email_confirmed: boolean;
  is_admin: boolean;
  username: string | null;
  display_name: string | null;
  avatar_path: string | null;
  meta_avatar: string | null;
  meta_name: string | null;
  focus_seconds: number;
  sessions: number;
  coins_from_focus: number;
  coins_adjusted: number;
  coins_spent: number;
  balance_snapshot: number | null;
  balance_updated_at: string | null;
  posts: number;
  total: number;
}

export interface AdminPost {
  id: string;
  user_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  kind: string;
  body: string;
  image_path: string | null;
  group_id: string | null;
  group_name: string | null;
  created_at: string;
  likes: number;
  comments: number;
  open_reports: number;
  total: number;
}

export interface AdminComment {
  id: string;
  user_id: string;
  username: string;
  display_name: string;
  body: string;
  created_at: string;
}

export type ContentKind = "post" | "comment" | "group" | "room" | "challenge";

export interface AdminReport {
  id: string;
  target_type: "post" | "comment" | "user" | "group" | "room";
  target_id: string;
  reason: string;
  status: "open" | "resolved" | "dismissed";
  created_at: string;
  reporter_username: string | null;
  reporter_email: string | null;
  preview: string | null;
  author_id: string | null;
  author_username: string | null;
  author_banned: boolean;
  target_exists: boolean;
}

export interface CoinLogEntry {
  id: string;
  user_id: string;
  email: string | null;
  username: string | null;
  amount: number;
  reason: string;
  created_at: string;
  admin_email: string | null;
}

// ---------------------------------------------------------------- Hàm gọi

const num = <T extends object>(rows: T[] | null, keys: (keyof T)[]) =>
  (rows ?? []).map((r) => {
    const o = { ...r } as Record<string, unknown>;
    for (const k of keys) if (o[k as string] != null) o[k as string] = Number(o[k as string]);
    return o as T;
  });

export const admin = {
  overview: async () => {
    const o = await rpc<AdminOverview>("admin_overview");
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number(v)])) as unknown as AdminOverview;
  },
  users: async (q: string, limit = 50, offset = 0) =>
    num(await rpc<AdminUser[]>("admin_list_users", { q, lim: limit, off: offset }), [
      "focus_seconds",
      "sessions",
      "coins_from_focus",
      "coins_adjusted",
      "coins_spent",
      "posts",
      "total",
    ]),
  setBan: (target: string, days: number) => rpc<string | null>("admin_set_ban", { target, days }),
  deleteUser: (target: string) => rpc<null>("admin_delete_user", { target }),
  adjustCoins: (target: string, amount: number, reason: string) => rpc<string>("admin_adjust_coins", { target, amount, reason }),
  rewardAll: (amount: number, reason: string) => rpc<number>("admin_reward_all", { amount, reason }),
  coinLog: async (target: string | null = null, limit = 100) => await rpc<CoinLogEntry[]>("admin_coin_log", { target, lim: limit }),
  posts: async (q: string, limit = 30, offset = 0) =>
    num(await rpc<AdminPost[]>("admin_list_posts", { q, lim: limit, off: offset }), ["likes", "comments", "open_reports", "total"]),
  postComments: (pid: string) => rpc<AdminComment[]>("admin_post_comments", { pid }),
  deleteContent: (kind: ContentKind, target: string) => rpc<null>("admin_delete_content", { kind, target }),
  reports: (onlyOpen: boolean) => rpc<AdminReport[]>("admin_list_reports", { only_open: onlyOpen, lim: 200 }),
  setReportStatus: (rid: string, status: AdminReport["status"]) => rpc<null>("admin_set_report_status", { rid, new_status: status }),
};

/** Ứng dụng báo số dư hiện tại lên máy chủ để admin xem được (bỏ qua lỗi nếu chưa chạy 0008) */
export async function reportMyBalance(balance: number) {
  const sb = getSupabase();
  if (!sb) return;
  try {
    await sb.rpc("set_my_coin_snapshot", { n: Math.round(balance) });
  } catch {
    /* bỏ qua */
  }
}
