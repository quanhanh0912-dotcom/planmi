"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Ban,
  Coins,
  ExternalLink,
  Flag,
  Gift,
  Heart,
  Lock,
  LockOpen,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { admin, AdminError, type AdminComment, type AdminPost, type AdminReport, type AdminUser, type CoinLogEntry } from "@/lib/admin";
import { publicUrl } from "@/lib/community";
import { cn, fmt } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Badge, Card, CardHeader, EmptyState, Field, Input, Segmented } from "@/components/ui/primitives";
import { Avatar } from "@/components/layout/app-shell";
import { formatDuration, Spinner, timeAgo, useAction } from "@/components/community/shared";

const n = (v: number) => v.toLocaleString("vi-VN");

// ---------------------------------------------------------------- Tải dữ liệu

export function useAsync<T>(fn: () => Promise<T>, key: string) {
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{ key: string; data?: T; error?: AdminError }>({ key: "" });
  const full = `${key}#${nonce}`;
  useEffect(() => {
    let alive = true;
    fnRef.current().then(
      (data) => alive && setState({ key: full, data }),
      (e: unknown) => alive && setState((s) => ({ key: full, data: s.data, error: e instanceof AdminError ? e : new AdminError(String((e as Error)?.message ?? e)) })),
    );
    return () => {
      alive = false;
    };
  }, [full]);
  return { data: state.data, error: state.key === full ? state.error : undefined, loading: state.key !== full, reload: () => setNonce((x) => x + 1) };
}

function ErrorBox({ error, onRetry }: { error: AdminError; onRetry: () => void }) {
  return (
    <Card>
      <EmptyState
        icon={<Ban />}
        title={error.missingSetup ? "Cần cập nhật cơ sở dữ liệu" : "Không tải được dữ liệu"}
        description={error.message}
        action={
          <Button variant="outline" onClick={onRetry}>
            <RotateCcw /> Thử lại
          </Button>
        }
      />
    </Card>
  );
}

function SearchBox({ placeholder, onSearch }: { placeholder: string; onSearch: (q: string) => void }) {
  const [q, setQ] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(q.trim());
  };
  return (
    <form onSubmit={submit} className="flex gap-2">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-fg" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="pl-9" aria-label={placeholder} />
      </div>
      <Button type="submit" variant="outline">
        Tìm
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------- Tổng quan

export function OverviewPanel({ onGo }: { onGo: (tab: "users" | "posts" | "reports" | "coins") => void }) {
  const { data, error, reload } = useAsync(() => admin.overview(), "overview");
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Spinner />;
  const tiles: { label: string; value: string; hint?: string; tone: string; go?: "users" | "posts" | "reports" | "coins" }[] = [
    { label: "Người dùng", value: n(data.users), hint: `+${n(data.new_users_7d)} trong 7 ngày`, tone: "#1F9C96", go: "users" },
    { label: "Đang học (7 ngày)", value: n(data.active_7d), hint: "người có phiên tập trung", tone: "#2F8F4E" },
    { label: "Tổng giờ học", value: formatDuration(data.focus_seconds), hint: `${formatDuration(data.focus_seconds_7d)} trong 7 ngày`, tone: "#E0A100" },
    { label: "Phiên tập trung", value: n(data.sessions), tone: "#FF7036" },
    { label: "Bài viết", value: n(data.posts), hint: `${n(data.comments)} bình luận`, tone: "#2B6CD8", go: "posts" },
    { label: "Báo cáo chờ xử lý", value: n(data.open_reports), tone: data.open_reports ? "#D64545" : "#6B7F75", go: "reports" },
    { label: "Tài khoản bị khóa", value: n(data.banned), tone: "#6B7F75", go: "users" },
    { label: "Nhóm · Phòng học", value: `${n(data.groups)} · ${n(data.rooms)}`, tone: "#9B59D0" },
    { label: "Xu admin đã điều chỉnh", value: n(data.coins_adjusted), tone: "#E0A100", go: "coins" },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tiles.map((t) => (
        <button
          key={t.label}
          type="button"
          disabled={!t.go}
          onClick={() => t.go && onGo(t.go)}
          className="rounded-[var(--radius-card)] border border-border bg-card p-5 text-left shadow-soft transition-colors enabled:hover:bg-card-muted"
        >
          <p className="text-sm font-semibold text-muted-fg">{t.label}</p>
          <p className="mt-1 text-[28px] leading-tight font-extrabold" style={{ color: t.tone }}>
            {t.value}
          </p>
          {t.hint && <p className="mt-0.5 text-xs text-muted-fg">{t.hint}</p>}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Khóa tài khoản

const BAN_OPTIONS = [
  { days: 1, label: "1 ngày" },
  { days: 3, label: "3 ngày" },
  { days: 7, label: "7 ngày" },
  { days: 30, label: "30 ngày" },
  { days: 36500, label: "Vĩnh viễn" },
];

export interface UserRef {
  id: string;
  name: string;
}

function BanDialog({ user, onClose, onDone }: { user: UserRef | null; onClose: () => void; onDone: () => void }) {
  const [days, setDays] = useState(7);
  const act = useAction();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={!!user}
      onClose={onClose}
      title={`Khóa tài khoản ${user?.name ?? ""}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={async () => {
              if (!user) return;
              setBusy(true);
              const r = await act(() => admin.setBan(user.id, days), "Đã khóa tài khoản");
              setBusy(false);
              if (r !== undefined) {
                onDone();
                onClose();
              }
            }}
          >
            <Lock /> Khóa
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted-fg">
        Người này sẽ bị đăng xuất khỏi mọi thiết bị, không đăng nhập được và không đăng bài, bình luận, tạo nhóm hay phòng học được cho tới khi hết hạn.
      </p>
      <div className="flex flex-wrap gap-2">
        {BAN_OPTIONS.map((o) => (
          <button
            key={o.days}
            type="button"
            onClick={() => setDays(o.days)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-semibold",
              days === o.days ? "border-danger bg-danger text-white" : "border-border bg-card hover:bg-card-muted",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </Dialog>
  );
}

function banText(until: string | null) {
  if (!until) return null;
  const d = new Date(until);
  if (d.getTime() <= Date.now()) return null;
  return d.getFullYear() - new Date().getFullYear() > 50 ? "Khóa vĩnh viễn" : `Khóa đến ${fmt(d, "dd/MM/yyyy HH:mm")}`;
}

// ---------------------------------------------------------------- Cộng / trừ xu

function CoinDialog({ user, onClose, onDone }: { user: AdminUser | null; onClose: () => void; onDone: () => void }) {
  const [sign, setSign] = useState<"plus" | "minus">("plus");
  const [amount, setAmount] = useState("50");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const act = useAction();
  const log = useAsync(() => (user ? admin.coinLog(user.id, 20) : Promise.resolve([] as CoinLogEntry[])), `log:${user?.id ?? ""}`);
  const value = Math.floor(Number(amount));
  const valid = Number.isFinite(value) && value > 0 && value <= 1_000_000;
  const name = user ? user.display_name || user.meta_name || user.email || "người dùng" : "";

  const submit = async () => {
    if (!user || !valid) return;
    setBusy(true);
    const r = await act(
      () => admin.adjustCoins(user.id, sign === "plus" ? value : -value, reason.trim()),
      sign === "plus" ? `Đã cộng ${n(value)} xu cho ${name}` : `Đã trừ ${n(value)} xu của ${name}`,
    );
    setBusy(false);
    if (r !== undefined) {
      setReason("");
      log.reload();
      onDone();
    }
  };

  return (
    <Dialog
      open={!!user}
      onClose={onClose}
      title={`Xu của ${name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Đóng
          </Button>
          <Button variant={sign === "plus" ? "primary" : "danger"} disabled={!valid || busy} onClick={submit}>
            {sign === "plus" ? <Plus /> : <Minus />}
            {sign === "plus" ? `Cộng ${valid ? n(value) : ""} xu` : `Trừ ${valid ? n(value) : ""} xu`}
          </Button>
        </>
      }
    >
      {user && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-xl bg-card-muted p-2.5">
              <p className="text-lg font-extrabold">{user.balance_snapshot == null ? "—" : n(user.balance_snapshot)}</p>
              <p className="text-xs text-muted-fg">Số dư hiện tại</p>
            </div>
            <div className="rounded-xl bg-card-muted p-2.5">
              <p className={cn("text-lg font-extrabold", user.coins_adjusted < 0 && "text-danger")}>{n(user.coins_adjusted)}</p>
              <p className="text-xs text-muted-fg">Admin điều chỉnh</p>
            </div>
            <div className="rounded-xl bg-card-muted p-2.5">
              <p className="text-lg font-extrabold">{n(user.coins_spent)}</p>
              <p className="text-xs text-muted-fg">Đã tiêu</p>
            </div>
          </div>
          <Segmented<"plus" | "minus">
            value={sign}
            onChange={setSign}
            options={[
              { value: "plus", label: "Cộng / thưởng xu", icon: <Plus /> },
              { value: "minus", label: "Trừ xu", icon: <Minus /> },
            ]}
          />
          <Field label="Số xu" htmlFor="adm-amount">
            <Input id="adm-amount" type="number" min={1} max={1000000} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {[10, 50, 100, 500, 1000].map((v) => (
              <button key={v} type="button" onClick={() => setAmount(String(v))} className="rounded-full bg-card-muted px-3 py-1 text-xs font-semibold hover:bg-secondary">
                {n(v)}
              </button>
            ))}
          </div>
          <Field label="Lý do (người dùng sẽ thấy)" htmlFor="adm-reason">
            <Input id="adm-reason" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Thưởng top 1 bảng xếp hạng tuần" />
          </Field>
          <div>
            <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted-fg uppercase">Lịch sử điều chỉnh</p>
            {!log.data ? (
              <Spinner className="py-4" />
            ) : log.data.length === 0 ? (
              <p className="text-sm text-muted-fg">Chưa có lần điều chỉnh nào.</p>
            ) : (
              <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
                {log.data.map((e) => (
                  <li key={e.id} className="flex items-center gap-2">
                    <span className={cn("w-16 shrink-0 font-bold tabular-nums", e.amount > 0 ? "text-[#2F8F4E] dark:text-[#7BD88F]" : "text-danger")}>
                      {e.amount > 0 ? "+" : ""}
                      {n(e.amount)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{e.reason || "—"}</span>
                    <span className="shrink-0 text-xs text-muted-fg">{timeAgo(e.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}

// ---------------------------------------------------------------- Người dùng

function userAvatarUrl(u: Pick<AdminUser, "meta_avatar" | "avatar_path">) {
  return u.meta_avatar || publicUrl("avatars", u.avatar_path);
}

export function UsersPanel({ meId }: { meId: string }) {
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(50);
  const { data, error, loading, reload } = useAsync(() => admin.users(q, limit), `users:${q}:${limit}`);
  const [coinUser, setCoinUser] = useState<AdminUser | null>(null);
  const [banUser, setBanUser] = useState<UserRef | null>(null);
  const [delUser, setDelUser] = useState<AdminUser | null>(null);
  const act = useAction();

  const total = data?.[0]?.total ?? 0;
  return (
    <div className="space-y-4">
      <SearchBox placeholder="Tìm theo email, tên hoặc username" onSearch={(v) => (setQ(v), setLimit(50))} />
      {error && !data ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.length === 0 ? (
        <Card>
          <EmptyState icon={<Users />} title="Không tìm thấy người dùng" />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <p className="border-b border-border px-5 py-3 text-sm text-muted-fg">
            {n(total)} người dùng{q && ` khớp với “${q}”`}
          </p>
          <ul className="divide-y divide-border">
            {data.map((u) => {
              const name = u.display_name || u.meta_name || u.email?.split("@")[0] || "Người dùng";
              const ban = banText(u.banned_until);
              const self = u.id === meId;
              return (
                <li key={u.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={name} url={userAvatarUrl(u)} className="size-11 text-sm" />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 font-bold">
                        <span className="truncate">{name}</span>
                        {u.username && <span className="text-sm font-medium text-muted-fg">@{u.username}</span>}
                        {u.is_admin && <Badge color="#1F9C96">Admin</Badge>}
                        {ban && <Badge color="#D64545">{ban}</Badge>}
                        {!u.email_confirmed && <Badge variant="outline">Chưa xác nhận email</Badge>}
                      </p>
                      <p className="truncate text-sm text-muted-fg">{u.email}</p>
                      <p className="mt-0.5 text-xs text-muted-fg">
                        Tham gia {fmt(u.created_at, "dd/MM/yyyy")} · {u.last_sign_in_at ? `đăng nhập ${timeAgo(u.last_sign_in_at)}` : "chưa đăng nhập"}
                      </p>
                    </div>
                  </div>
                  <div className="grid shrink-0 grid-cols-3 gap-2 text-center text-xs lg:w-72">
                    <div>
                      <p className="text-sm font-bold">{formatDuration(u.focus_seconds)}</p>
                      <p className="text-muted-fg">{n(u.sessions)} phiên</p>
                    </div>
                    <div title={u.balance_updated_at ? `Cập nhật ${timeAgo(u.balance_updated_at)}` : "Người dùng chưa mở ứng dụng từ khi bật trang quản trị"}>
                      <p className="inline-flex items-center gap-1 text-sm font-bold">
                        <Coins className="size-3.5 text-[#E0A100]" />
                        {u.balance_snapshot == null ? "—" : n(u.balance_snapshot)}
                      </p>
                      <p className="text-muted-fg">số dư xu</p>
                    </div>
                    <div>
                      <p className="text-sm font-bold">{n(u.posts)}</p>
                      <p className="text-muted-fg">bài viết</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5 lg:justify-end">
                    <Button size="sm" variant="outline" onClick={() => setCoinUser(u)}>
                      <Coins /> Xu
                    </Button>
                    {u.username && (
                      <Link href={`/u/${u.username}`} className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-btn)] border border-border bg-card px-3 text-xs font-medium hover:bg-card-muted">
                        <ExternalLink className="size-4" /> Hồ sơ
                      </Link>
                    )}
                    {!u.is_admin && !self && (
                      <>
                        {ban ? (
                          <Button size="sm" variant="outline" onClick={() => act(() => admin.setBan(u.id, 0), "Đã mở khóa").then((r) => r !== undefined && reload())}>
                            <LockOpen /> Mở khóa
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => setBanUser({ id: u.id, name })}>
                            <Lock /> Khóa
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDelUser(u)} aria-label={`Xóa tài khoản ${name}`}>
                          <Trash2 />
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {data.length < total && (
            <div className="border-t border-border p-3 text-center">
              <Button variant="ghost" disabled={loading} onClick={() => setLimit((l) => l + 50)}>
                Tải thêm
              </Button>
            </div>
          )}
        </Card>
      )}
      <CoinDialog user={coinUser} onClose={() => setCoinUser(null)} onDone={reload} />
      <BanDialog user={banUser} onClose={() => setBanUser(null)} onDone={reload} />
      <ConfirmDialog
        open={!!delUser}
        onClose={() => setDelUser(null)}
        title="Xóa vĩnh viễn tài khoản?"
        message={`Tài khoản ${delUser?.email ?? ""} cùng toàn bộ dữ liệu học tập, bài viết, bình luận của người này sẽ bị xóa và không thể khôi phục.`}
        confirmLabel="Xóa tài khoản"
        onConfirm={() => delUser && act(() => admin.deleteUser(delUser.id), "Đã xóa tài khoản").then((r) => r !== undefined && reload())}
      />
    </div>
  );
}

// ---------------------------------------------------------------- Bài viết

function PostComments({ postId, onChanged }: { postId: string; onChanged: () => void }) {
  const { data, error, reload } = useAsync(() => admin.postComments(postId), `comments:${postId}`);
  const act = useAction();
  const [del, setDel] = useState<AdminComment | null>(null);
  if (error && !data) return <p className="text-sm text-danger">{error.message}</p>;
  if (!data) return <Spinner className="py-4" />;
  if (!data.length) return <p className="text-sm text-muted-fg">Chưa có bình luận.</p>;
  return (
    <>
      <ul className="space-y-2">
        {data.map((c) => (
          <li key={c.id} className="flex items-start gap-2 rounded-xl bg-card-muted px-3 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-fg">
                <span className="font-bold text-fg">{c.display_name || c.username}</span> @{c.username} · {timeAgo(c.created_at)}
              </p>
              <p className="whitespace-pre-wrap">{c.body}</p>
            </div>
            <Button size="icon-sm" variant="ghost" className="text-danger" onClick={() => setDel(c)} aria-label="Xóa bình luận">
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!del}
        onClose={() => setDel(null)}
        title="Xóa bình luận?"
        message={del?.body.slice(0, 200) ?? ""}
        onConfirm={() =>
          del &&
          act(() => admin.deleteContent("comment", del.id), "Đã xóa bình luận").then((r) => {
            if (r !== undefined) {
              reload();
              onChanged();
            }
          })
        }
      />
    </>
  );
}

function PostRow({ p, onChanged, onBan }: { p: AdminPost; onChanged: () => void; onBan: (u: UserRef) => void }) {
  const [open, setOpen] = useState(false);
  const [del, setDel] = useState(false);
  const act = useAction();
  const img = publicUrl("community", p.image_path);
  const name = p.display_name || p.username;
  return (
    <li className="px-5 py-4">
      <div className="flex items-start gap-3">
        <Avatar name={name} url={publicUrl("avatars", p.avatar_path)} className="size-10 text-xs" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-sm">
            <Link href={`/u/${p.username}`} className="font-bold hover:underline">
              {name}
            </Link>
            <span className="text-muted-fg">@{p.username} · {timeAgo(p.created_at)}</span>
            {p.group_name && <Badge variant="outline">Nhóm: {p.group_name}</Badge>}
            {p.open_reports > 0 && (
              <Badge color="#D64545">
                <Flag className="size-3" /> {p.open_reports} báo cáo
              </Badge>
            )}
          </p>
          {p.body && <p className="mt-1 line-clamp-6 text-[15px] whitespace-pre-wrap">{p.body}</p>}
          {!p.body && p.kind !== "text" && <p className="mt-1 text-sm text-muted-fg">Bài chia sẻ tự động ({p.kind})</p>}
          {img && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img} alt="" className="mt-2 max-h-48 rounded-xl border border-border object-cover" />
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="mr-2 inline-flex items-center gap-1 text-xs text-muted-fg">
              <Heart className="size-3.5" /> {n(p.likes)}
            </span>
            <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)}>
              <MessageCircle /> {n(p.comments)} bình luận
            </Button>
            <Link href={`/community/post/${p.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-btn)] px-3 text-xs font-medium hover:bg-card-muted">
              <ExternalLink className="size-4" /> Mở
            </Link>
            <Button size="sm" variant="ghost" onClick={() => onBan({ id: p.user_id, name })}>
              <Lock /> Khóa tác giả
            </Button>
            <Button size="sm" variant="ghost" className="text-danger" onClick={() => setDel(true)}>
              <Trash2 /> Xóa bài
            </Button>
          </div>
          {open && (
            <div className="mt-2">
              <PostComments postId={p.id} onChanged={onChanged} />
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={del}
        onClose={() => setDel(false)}
        title="Xóa bài viết?"
        message="Bài viết cùng lượt thích và bình luận sẽ bị xóa vĩnh viễn. Báo cáo liên quan được đánh dấu đã xử lý."
        confirmLabel="Xóa bài"
        onConfirm={() => act(() => admin.deleteContent("post", p.id), "Đã xóa bài viết").then((r) => r !== undefined && onChanged())}
      />
    </li>
  );
}

export function PostsPanel() {
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(30);
  const { data, error, loading, reload } = useAsync(() => admin.posts(q, limit), `posts:${q}:${limit}`);
  const [banUser, setBanUser] = useState<UserRef | null>(null);
  const total = data?.[0]?.total ?? 0;
  return (
    <div className="space-y-4">
      <SearchBox placeholder="Tìm theo nội dung hoặc tác giả" onSearch={(v) => (setQ(v), setLimit(30))} />
      {error && !data ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.length === 0 ? (
        <Card>
          <EmptyState icon={<MessageCircle />} title="Chưa có bài viết nào" />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <p className="border-b border-border px-5 py-3 text-sm text-muted-fg">{n(total)} bài viết (kể cả trong nhóm riêng tư)</p>
          <ul className="divide-y divide-border">
            {data.map((p) => (
              <PostRow key={p.id} p={p} onChanged={reload} onBan={setBanUser} />
            ))}
          </ul>
          {data.length < total && (
            <div className="border-t border-border p-3 text-center">
              <Button variant="ghost" disabled={loading} onClick={() => setLimit((l) => l + 30)}>
                Tải thêm
              </Button>
            </div>
          )}
        </Card>
      )}
      <BanDialog user={banUser} onClose={() => setBanUser(null)} onDone={reload} />
    </div>
  );
}

// ---------------------------------------------------------------- Báo cáo

const TARGET_LABEL: Record<AdminReport["target_type"], string> = {
  post: "Bài viết",
  comment: "Bình luận",
  user: "Người dùng",
  group: "Nhóm",
  room: "Phòng học",
};
const STATUS_LABEL: Record<AdminReport["status"], string> = { open: "Chờ xử lý", resolved: "Đã xử lý", dismissed: "Đã bỏ qua" };

export function ReportsPanel({ onChanged }: { onChanged?: () => void }) {
  const [onlyOpen, setOnlyOpen] = useState(true);
  const { data, error, reload } = useAsync(() => admin.reports(onlyOpen), `reports:${onlyOpen}`);
  const [banUser, setBanUser] = useState<UserRef | null>(null);
  const act = useAction();
  const done = () => {
    reload();
    onChanged?.();
  };
  return (
    <div className="space-y-4">
      <Segmented<"open" | "all">
        value={onlyOpen ? "open" : "all"}
        onChange={(v) => setOnlyOpen(v === "open")}
        options={[
          { value: "open", label: "Chờ xử lý" },
          { value: "all", label: "Tất cả" },
        ]}
      />
      {error && !data ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : data.length === 0 ? (
        <Card>
          <EmptyState icon={<Flag />} title={onlyOpen ? "Không có báo cáo nào cần xử lý 🎉" : "Chưa có báo cáo nào"} />
        </Card>
      ) : (
        <div className="space-y-3">
          {data.map((r) => (
            <Card key={r.id} className="p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge color="#D64545">{TARGET_LABEL[r.target_type]}</Badge>
                <Badge variant="outline">{STATUS_LABEL[r.status]}</Badge>
                <span className="text-muted-fg">
                  {r.reporter_username ? `@${r.reporter_username}` : r.reporter_email ?? "Ai đó"} báo cáo {timeAgo(r.created_at)}
                </span>
              </div>
              <p className="mt-2 text-[15px]">
                <span className="font-semibold">Lý do:</span> {r.reason}
              </p>
              <div className="mt-2 rounded-xl bg-card-muted px-3 py-2 text-sm">
                {r.target_exists ? (
                  <>
                    {r.author_username && (
                      <p className="mb-0.5 text-xs text-muted-fg">
                        {r.target_type === "user" ? "Tài khoản" : "Tác giả"}: @{r.author_username}
                        {r.author_banned && " · đang bị khóa"}
                      </p>
                    )}
                    <p className="line-clamp-4 whitespace-pre-wrap">{r.preview || "(không có nội dung chữ)"}</p>
                  </>
                ) : (
                  <p className="text-muted-fg">Nội dung đã bị xóa.</p>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {r.target_type === "post" && r.target_exists && (
                  <Link href={`/community/post/${r.target_id}`} className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-btn)] border border-border bg-card px-3 text-xs font-medium hover:bg-card-muted">
                    <ExternalLink className="size-4" /> Xem bài
                  </Link>
                )}
                {r.target_type !== "user" && r.target_exists && (
                  <Button size="sm" variant="danger" onClick={() => act(() => admin.deleteContent(r.target_type as "post", r.target_id), "Đã xóa nội dung").then((x) => x !== undefined && done())}>
                    <Trash2 /> Xóa {TARGET_LABEL[r.target_type].toLowerCase()}
                  </Button>
                )}
                {r.author_id && !r.author_banned && (
                  <Button size="sm" variant="outline" onClick={() => setBanUser({ id: r.author_id!, name: r.author_username ? `@${r.author_username}` : "người dùng" })}>
                    <Lock /> Khóa {r.target_type === "user" ? "tài khoản" : "tác giả"}
                  </Button>
                )}
                {r.status === "open" ? (
                  <>
                    <Button size="sm" variant="outline" onClick={() => act(() => admin.setReportStatus(r.id, "resolved"), "Đã đánh dấu xử lý").then((x) => x !== undefined && done())}>
                      Đã xử lý
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => act(() => admin.setReportStatus(r.id, "dismissed"), "Đã bỏ qua báo cáo").then((x) => x !== undefined && done())}>
                      Bỏ qua
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => act(() => admin.setReportStatus(r.id, "open")).then((x) => x !== undefined && done())}>
                    <RotateCcw /> Mở lại
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      <BanDialog user={banUser} onClose={() => setBanUser(null)} onDone={done} />
    </div>
  );
}

// ---------------------------------------------------------------- Xu

export function CoinsPanel() {
  const log = useAsync(() => admin.coinLog(null, 200), "coinlog");
  const [amount, setAmount] = useState("20");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const act = useAction();
  const value = Math.floor(Number(amount));
  const valid = Number.isFinite(value) && value > 0 && value <= 100000;
  return (
    <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
      <Card className="h-fit">
        <CardHeader title="Thưởng xu cho tất cả" icon={<Gift />} tone="#E0A100" subtitle="Mỗi người dùng (trừ tài khoản bị khóa) nhận số xu này" />
        <div className="space-y-3 px-5 pb-5">
          <Field label="Số xu mỗi người" htmlFor="adm-all-amount">
            <Input id="adm-all-amount" type="number" min={1} max={100000} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Lý do (người dùng sẽ thấy)" htmlFor="adm-all-reason">
            <Input id="adm-all-reason" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Quà mừng năm mới" />
          </Field>
          <Button className="w-full" disabled={!valid} onClick={() => setConfirm(true)}>
            <Gift /> Thưởng {valid ? n(value) : ""} xu
          </Button>
          <p className="text-xs text-muted-fg">Muốn cộng hoặc trừ xu cho từng người, vào tab Người dùng và bấm nút Xu.</p>
        </div>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title="Lịch sử điều chỉnh xu" icon={<Coins />} tone="#E0A100" />
        {log.error && !log.data ? (
          <p className="px-5 pb-5 text-sm text-danger">{log.error.message}</p>
        ) : !log.data ? (
          <Spinner />
        ) : log.data.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted-fg">Chưa có lần điều chỉnh nào.</p>
        ) : (
          <ul className="max-h-[560px] divide-y divide-border overflow-y-auto">
            {log.data.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                <span className={cn("w-20 shrink-0 font-bold tabular-nums", e.amount > 0 ? "text-[#2F8F4E] dark:text-[#7BD88F]" : "text-danger")}>
                  {e.amount > 0 ? "+" : ""}
                  {n(e.amount)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{e.username ? `@${e.username}` : e.email}</p>
                  <p className="truncate text-xs text-muted-fg">{e.reason || "—"}</p>
                </div>
                <span className="shrink-0 text-xs text-muted-fg">{timeAgo(e.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Thưởng xu cho tất cả người dùng?"
        message={`Mỗi người dùng sẽ nhận ${valid ? n(value) : 0} xu${reason.trim() ? ` với lý do “${reason.trim()}”` : ""}.`}
        confirmLabel="Thưởng"
        onConfirm={() =>
          act(() => admin.rewardAll(value, reason.trim())).then((count) => {
            if (count === undefined) return;
            log.reload();
            setReason("");
            act(async () => count, `Đã thưởng ${n(value)} xu cho ${n(count)} người`);
          })
        }
      />
    </div>
  );
}
