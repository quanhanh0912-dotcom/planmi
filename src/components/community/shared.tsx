"use client";

import { treeTier } from "@/lib/logic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { vi } from "date-fns/locale";
import { Database, Loader2, LogIn, Users } from "lucide-react";
import { useStore } from "@/store/store";
import { Avatar } from "@/components/layout/app-shell";
import { Card, EmptyState } from "@/components/ui/primitives";
import { defaultSpot, type SceneObject } from "@/components/garden/garden-scene";
import { CommunityError, ensureMyProfile, publicUrl, updateMyCard, updateMyDetails, type ProfileCard, type PublicStats } from "@/lib/community";
import { supabaseConfigured } from "@/lib/supabase";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------- Hồ sơ của tôi

let cache: { uid: string; promise: Promise<ProfileCard> } | null = null;
const listeners = new Set<(c: ProfileCard) => void>();

export function publishMe(c: ProfileCard) {
  if (cache) cache = { uid: c.userId, promise: Promise.resolve(c) };
  listeners.forEach((l) => l(c));
}

/** Lấy hồ sơ cộng đồng của tôi (tự tạo lần đầu). Dùng chung cache cho mọi trang. */
export function useMe() {
  const { user, mode, ready, displayName } = useStore();
  const [me, setMe] = useState<ProfileCard | null>(null);
  const [error, setError] = useState<CommunityError | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    listeners.add(setMe);
    return () => {
      listeners.delete(setMe);
    };
  }, []);

  useEffect(() => {
    if (!ready || mode !== "account" || !user) return;
    let alive = true;
    const avatarPath = user.photoUploaded && user.avatarUrl ? user.avatarUrl.split("/avatars/")[1] ?? null : null;
    if (!cache || cache.uid !== user.id) cache = { uid: user.id, promise: ensureMyProfile(user.id, displayName || user.name, avatarPath) };
    cache.promise
      .then(async (c) => {
        // Đồng bộ ảnh đại diện mới nhất sang hồ sơ công khai
        if (avatarPath !== c.avatarPath) {
          await updateMyCard(c.userId, { avatarPath }).catch(() => {});
          c = { ...c, avatarPath };
          cache = { uid: c.userId, promise: Promise.resolve(c) };
        }
        if (alive) {
          publishMe(c);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        cache = null;
        if (alive) setError(e instanceof CommunityError ? e : new CommunityError(String((e as Error)?.message ?? e)));
      });
    return () => {
      alive = false;
    };
  }, [ready, mode, user, displayName, nonce]);

  const state: "loading" | "guest" | "error" | "ready" = !ready ? "loading" : mode !== "account" ? "guest" : error ? "error" : me ? "ready" : "loading";
  return { state, me, error, retry: () => setNonce((n) => n + 1) };
}

// ---------------------------------------------------------------- Thống kê công khai

export function useMyGardenObjects(limit = 80): SceneObject[] {
  const { data } = useStore();
  return useMemo(() => {
    const spots = new Map(data.gardenSpots.map((g) => [g.id, g]));
    const trees = data.focusSessions.filter((s) => s.plantedSpecies).sort((a, b) => b.endedAt.localeCompare(a.endedAt)).slice(0, limit);
    return [
      ...trees.map((t, i, arr) => {
        const sp = spots.get(t.id) ?? defaultSpot(t.id, i, arr.length);
        return { id: t.id, kind: "tree" as const, ref: t.plantedSpecies!, x: Math.round(sp.x * 10) / 10, y: Math.round(sp.y * 10) / 10, tier: treeTier(t.focusSeconds) };
      }),
      ...data.purchases
        .filter((p) => p.itemId.startsWith("decor:") && spots.has(p.id))
        .slice(0, 30)
        .map((p) => ({ id: p.id, kind: "decor" as const, ref: p.itemId, x: spots.get(p.id)!.x, y: spots.get(p.id)!.y })),
    ];
  }, [data.focusSessions, data.gardenSpots, data.purchases, limit]);
}

export function useMyStats(): PublicStats {
  const { derived, data, pref } = useStore();
  const objects = useMyGardenObjects();
  const theme = pref("gardenTheme");
  return {
    totalFocusSeconds: derived.totalFocusSeconds,
    streak: derived.streak.current,
    longestStreak: derived.streak.longest,
    trees: derived.treeCount,
    sessions: data.focusSessions.length,
    achievements: derived.achievements.filter((a) => a.unlocked).map((a) => a.id),
    garden: { theme, objects },
  };
}

/** Đẩy ảnh chụp thống kê lên hồ sơ công khai (chỉ khi có thay đổi) */
export function useSyncStats(me: ProfileCard | null) {
  const stats = useMyStats();
  const { ready } = useStore();
  const json = JSON.stringify(stats);
  useEffect(() => {
    if (!me || !ready) return;
    const key = `planmi:stats:${me.userId}`;
    if (sessionStorage.getItem(key) === json) return;
    const t = setTimeout(() => {
      updateMyDetails(me.userId, { stats: JSON.parse(json) as PublicStats })
        .then(() => sessionStorage.setItem(key, json))
        .catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [me, json, ready]);
}

// ---------------------------------------------------------------- UI dùng chung

export function UserAvatar({ card, className }: { card: Pick<ProfileCard, "displayName" | "avatarPath"> | null; className?: string }) {
  return <Avatar name={card?.displayName ?? "?"} url={publicUrl("avatars", card?.avatarPath)} className={className} />;
}

export function UserLink({ card, className }: { card: ProfileCard | null; className?: string }) {
  if (!card) return <span className={className}>Người dùng</span>;
  return (
    <Link href={`/u/${card.username}`} className={cn("font-bold hover:underline", className)}>
      {card.displayName}
    </Link>
  );
}

export function timeAgo(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (Date.now() - d.getTime() < 45_000) return "vừa xong";
  return formatDistanceToNowStrict(d, { locale: vi, addSuffix: true });
}

export function formatDuration(seconds: number) {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} giờ ${r} phút` : `${h} giờ`;
}

/** Bọc trang cộng đồng: khách → mời đăng nhập; chưa chạy migration → hướng dẫn */
export function CommunityGate({ children, feature = "Cộng đồng" }: { children: (me: ProfileCard) => ReactNode; feature?: string }) {
  const { state, me, error, retry } = useMe();
  if (!supabaseConfigured || state === "guest")
    return (
      <Card className="mx-auto max-w-xl">
        <EmptyState
          icon={<Users />}
          title={`Đăng nhập để dùng ${feature}`}
          description="Cộng đồng và phòng học chung cần tài khoản để kết nối với bạn học. Dữ liệu học tập của bạn vẫn riêng tư cho tới khi bạn chủ động chia sẻ."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/login" className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-btn)] border border-border bg-card px-4 text-sm font-semibold hover:bg-card-muted">
                <LogIn className="size-4" /> Đăng nhập
              </Link>
              <Link href="/register" className="inline-flex h-10 items-center rounded-[var(--radius-btn)] bg-primary-strong px-4 text-sm font-semibold text-primary-fg shadow-soft hover:brightness-110">
                Tạo tài khoản miễn phí
              </Link>
            </div>
          }
        />
      </Card>
    );
  if (state === "error")
    return (
      <Card className="mx-auto max-w-xl">
        <EmptyState
          icon={<Database />}
          title={error?.missingSetup ? "Cần cập nhật cơ sở dữ liệu" : "Không tải được dữ liệu"}
          description={error?.message}
          action={
            <button onClick={retry} className="h-10 rounded-[var(--radius-btn)] border border-border px-4 text-sm font-semibold hover:bg-card-muted">
              Thử lại
            </button>
          }
        />
      </Card>
    );
  if (state === "loading" || !me) return <Spinner />;
  return <>{children(me)}</>;
}

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={cn("flex justify-center py-16 text-muted-fg", className)}>
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}

/** Gọi API và hiện toast khi lỗi */
export function useAction() {
  const toast = useToast();
  return useCallback(
    async <T,>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> => {
      try {
        const r = await fn();
        if (okMsg) toast({ kind: "success", title: okMsg });
        return r;
      } catch (e) {
        toast({ kind: "error", title: "Có lỗi xảy ra", description: (e as Error)?.message });
        return undefined;
      }
    },
    [toast],
  );
}

export const SUBJECT_SUGGESTIONS = ["Tiếng Anh", "IELTS", "TOEIC", "Toán", "Văn", "Lý", "Hóa", "Sinh", "Lập trình", "Tiếng Nhật", "Tiếng Hàn", "Tiếng Trung", "Kinh tế", "Thiết kế", "Marketing"];

/** Công tắc bật/tắt có nhãn hiển thị */
export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-start gap-3 text-left disabled:opacity-60"
    >
      <span className={cn("mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors", checked ? "bg-primary-strong" : "bg-border-strong")}>
        <span className={cn("size-5 rounded-full bg-white shadow transition-transform", checked && "translate-x-5")} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        {description && <span className="block text-xs text-muted-fg">{description}</span>}
      </span>
    </button>
  );
}
