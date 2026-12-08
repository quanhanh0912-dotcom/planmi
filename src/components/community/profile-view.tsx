"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Ban, Camera, Clock, Flame, Flag, Globe, ImagePlus, Loader2, Lock, MoreHorizontal, Pencil, Sprout, Target, Trash2, Trophy, UserRound } from "lucide-react";
import { useStore } from "@/store/store";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardHeader, EmptyState, Field, Input, Textarea } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/dialog";
import { MenuItem, Popover } from "@/components/ui/popover";
import { TagInput } from "@/components/ui/tag-input";
import { useToast } from "@/components/ui/toast";
import { AvatarUploader } from "@/components/account/avatar-uploader";
import { GardenScene } from "@/components/garden/garden-scene";
import { ACHIEVEMENTS, TONE_COLOR } from "@/lib/achievements";
import {
  block,
  getProfileByUsername,
  listFollows,
  myFollowing,
  publicUrl,
  removeCommunityImage,
  shrinkImage,
  updateMyCard,
  updateMyDetails,
  uploadCommunityImage,
  type ProfileCard,
  type ProfileDetails,
  type PublicStats,
} from "@/lib/community";
import { cn } from "@/lib/utils";
import { Feed } from "./feed";
import { ReportDialog } from "./post";
import { FollowButton } from "./tabs";
import { formatDuration, publishMe, Spinner, SUBJECT_SUGGESTIONS, Switch, useMyStats, UserAvatar, UserLink } from "./shared";

type Loaded = { card: ProfileCard; details: ProfileDetails | null; followers: number; following: number };

export function ProfileView({ username, me }: { username: string; me: ProfileCard }) {
  const toast = useToast();
  const [p, setP] = useState<Loaded | null | undefined>(undefined);
  const [isFollowing, setIsFollowing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [list, setList] = useState<"followers" | "following" | null>(null);
  const [reporting, setReporting] = useState(false);
  const myStats = useMyStats();

  const load = useCallback(async () => {
    try {
      const r = await getProfileByUsername(username);
      setP(r);
      if (r && r.card.userId !== me.userId) setIsFollowing((await myFollowing(me.userId)).has(r.card.userId));
    } catch (e) {
      setP(null);
      toast({ kind: "error", title: "Không tải được hồ sơ", description: (e as Error).message });
    }
  }, [username, me.userId, toast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (p === undefined) return <Spinner />;
  if (p === null)
    return (
      <Card>
        <EmptyState icon={<UserRound />} title="Không tìm thấy người dùng" description={`Không có ai với tên @${username}.`} />
      </Card>
    );

  const mine = p.card.userId === me.userId;
  const card = mine ? { ...p.card, ...me } : p.card;
  const visible = mine || (card.isPublic && p.details);
  const stats: PublicStats = mine ? myStats : (p.details?.stats ?? {});
  const cover = publicUrl("community", p.details?.coverPath);
  const unlocked = ACHIEVEMENTS.filter((a) => stats.achievements?.includes(a.id));

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="relative h-36 bg-gradient-to-r from-[#CFF1D2] via-[#BFF2F0] to-[#FFE58A] sm:h-48 dark:from-[#16402B] dark:via-[#12403F] dark:to-[#4A3F12]">
          {cover && visible && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="absolute inset-0 size-full object-cover" />
          )}
        </div>
        <div className="px-5 pb-5">
          <div className="-mt-12 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <span className="relative z-10 w-fit rounded-full border-4 border-card bg-card">
              <UserAvatar card={card} className="size-24 text-3xl" />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {mine ? (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <Pencil /> Chỉnh sửa hồ sơ
                </Button>
              ) : (
                <>
                  <FollowButton
                    me={me}
                    target={card.userId}
                    following={isFollowing}
                    size="md"
                    onChange={(v) => {
                      setIsFollowing(v);
                      setP({ ...p, followers: p.followers + (v ? 1 : -1) });
                    }}
                  />
                  <Popover
                    trigger={({ toggle }) => (
                      <Button variant="outline" size="icon" onClick={toggle} aria-label="Tùy chọn">
                        <MoreHorizontal />
                      </Button>
                    )}
                  >
                    {(close) => (
                      <>
                        <MenuItem icon={<Flag />} onClick={() => (close(), setReporting(true))}>Báo cáo người dùng</MenuItem>
                        <MenuItem
                          icon={<Ban />}
                          className="text-danger"
                          onClick={async () => {
                            close();
                            try {
                              await block(me.userId, card.userId);
                              toast({ kind: "info", title: `Đã chặn ${card.displayName}`, description: "Hai bạn sẽ không thấy bài viết của nhau." });
                              setIsFollowing(false);
                              void load();
                            } catch (e) {
                              toast({ kind: "error", title: "Không chặn được", description: (e as Error).message });
                            }
                          }}
                        >
                          Chặn
                        </MenuItem>
                      </>
                    )}
                  </Popover>
                </>
              )}
            </div>
          </div>
          <div className="mt-3">
            <h1 className="flex items-center gap-2 text-[26px] leading-tight font-extrabold">
              {card.displayName}
              {card.isPublic ? <Globe className="size-4 text-muted-fg" aria-label="Hồ sơ công khai" /> : <Lock className="size-4 text-muted-fg" aria-label="Hồ sơ riêng tư" />}
            </h1>
            <p className="text-sm text-muted-fg">@{card.username}</p>
          </div>
          <div className="mt-3 flex gap-5 text-sm">
            <button onClick={() => setList("followers")} className="hover:underline">
              <b className="text-base">{p.followers}</b> <span className="text-muted-fg">người theo dõi</span>
            </button>
            <button onClick={() => setList("following")} className="hover:underline">
              <b className="text-base">{p.following}</b> <span className="text-muted-fg">đang theo dõi</span>
            </button>
          </div>
          {visible && p.details?.bio && <p className="mt-3 text-[15px] whitespace-pre-wrap">{p.details.bio}</p>}
          {visible && p.details?.goal && (
            <p className="mt-2 flex items-start gap-2 text-[15px]">
              <Target className="mt-0.5 size-4 shrink-0 text-primary" /> <span><b>Mục tiêu:</b> {p.details.goal}</span>
            </p>
          )}
          {visible && !!p.details?.subjects.length && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {p.details.subjects.map((s) => (
                <Badge key={s} className="px-2.5 py-1 text-xs">{s}</Badge>
              ))}
            </div>
          )}
          {mine && !card.isPublic && (
            <p className="mt-3 rounded-xl bg-card-muted px-3 py-2 text-sm text-muted-fg">
              🔒 Hồ sơ đang riêng tư: người khác chỉ thấy tên và ảnh đại diện. Bật “Công khai hồ sơ” trong phần chỉnh sửa để bạn học tìm thấy bạn.
            </p>
          )}
        </div>
      </Card>

      {!visible ? (
        <Card>
          <EmptyState icon={<Lock />} title="Hồ sơ riêng tư" description={`${card.displayName} chưa công khai thông tin học tập.`} />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile icon={<Clock />} tone="#2B6CD8" label="Tổng thời gian học" value={formatDuration(stats.totalFocusSeconds ?? 0)} />
            <StatTile icon={<Flame />} tone="#FF7036" label="Chuỗi ngày học" value={`${stats.streak ?? 0} ngày`} sub={`Dài nhất ${stats.longestStreak ?? 0} ngày`} />
            <StatTile icon={<Sprout />} tone="#2F9E5B" label="Cây đã trồng" value={`${stats.trees ?? 0} cây`} />
            <StatTile icon={<Trophy />} tone="#B88600" label="Thành tựu" value={`${unlocked.length}/${ACHIEVEMENTS.length}`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] [&>*]:min-w-0">
            <div className="space-y-4">
              {stats.garden && stats.garden.objects.length > 0 && (
                <Card className="overflow-hidden">
                  <CardHeader title="Khu vườn" icon={<Sprout />} tone="#4FAE24" subtitle={`${stats.trees ?? 0} cây`} />
                  <GardenScene themeId={stats.garden.theme || "spring"} objects={stats.garden.objects} className="block h-auto w-full" />
                </Card>
              )}
              <h2 className="pt-1 text-lg font-bold">Bài viết</h2>
              <Feed key={card.userId} me={me} scope="user" userId={card.userId} composer={mine} emptyText={mine ? "Chia sẻ điều gì đó với cộng đồng nhé!" : `${card.displayName} chưa đăng bài nào.`} />
            </div>
            <Card className="h-fit">
              <CardHeader title="Thành tựu" icon={<Trophy />} tone="#B88600" />
              <div className="grid grid-cols-3 gap-2 px-5 pb-5">
                {unlocked.length === 0 && <p className="col-span-3 text-sm text-muted-fg">Chưa mở khóa thành tựu nào.</p>}
                {unlocked.map((a) => (
                  <div key={a.id} title={a.description} className="flex flex-col items-center gap-1 rounded-xl p-2 text-center" style={{ background: `color-mix(in srgb, ${TONE_COLOR[a.tone]} 12%, transparent)` }}>
                    <span className="text-2xl">{a.icon}</span>
                    <span className="text-[11px] leading-tight font-semibold">{a.name}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}

      {mine && editing && (
        <EditProfileDialog
          card={card}
          details={p.details}
          onClose={() => setEditing(false)}
          onSaved={(c, d) => {
            publishMe(c);
            setP({ ...p, card: c, details: d });
            if (c.username !== username) history.replaceState(null, "", "/profile");
          }}
        />
      )}
      <FollowListDialog userId={card.userId} kind={list} onClose={() => setList(null)} />
      <ReportDialog open={reporting} onClose={() => setReporting(false)} type="user" id={card.userId} />
    </div>
  );
}

function StatTile({ icon, tone, label, value, sub }: { icon: React.ReactNode; tone: string; label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <span className="flex size-10 items-center justify-center rounded-xl [&_svg]:size-5" style={{ background: `color-mix(in srgb, ${tone} 15%, transparent)`, color: tone }}>
        {icon}
      </span>
      <p className="mt-3 text-sm text-muted-fg">{label}</p>
      <p className="text-xl font-extrabold">{value}</p>
      {sub && <p className="text-xs text-muted-fg">{sub}</p>}
    </Card>
  );
}

function FollowListDialog({ userId, kind, onClose }: { userId: string; kind: "followers" | "following" | null; onClose: () => void }) {
  const [rows, setRows] = useState<ProfileCard[] | null>(null);
  useEffect(() => {
    if (!kind) return;
    let alive = true;
    listFollows(userId, kind)
      .then((r) => alive && setRows(r))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
      setRows(null);
    };
  }, [userId, kind]);
  return (
    <Dialog open={!!kind} onClose={onClose} title={kind === "followers" ? "Người theo dõi" : "Đang theo dõi"} size="sm">
      {rows === null ? (
        <Spinner className="py-6" />
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-fg">Chưa có ai.</p>
      ) : (
        <div className="-mx-2 max-h-96 overflow-y-auto">
          {rows.map((c) => (
            <Link key={c.userId} href={`/u/${c.username}`} onClick={onClose} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-card-muted">
              <UserAvatar card={c} className="size-9" />
              <div className="min-w-0">
                <UserLink card={c} className="block truncate" />
                <p className="text-xs text-muted-fg">@{c.username}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Dialog>
  );
}

function EditProfileDialog({ card, details, onClose, onSaved }: { card: ProfileCard; details: ProfileDetails | null; onClose: () => void; onSaved: (c: ProfileCard, d: ProfileDetails) => void }) {
  const toast = useToast();
  const { updateProfile } = useStore();
  const [f, setF] = useState({
    displayName: card.displayName,
    username: card.username,
    bio: details?.bio ?? "",
    goal: details?.goal ?? "",
    subjects: details?.subjects ?? [],
    isPublic: card.isPublic,
    showOnLeaderboard: card.showOnLeaderboard,
  });
  const [coverPath, setCoverPath] = useState<string | null>(details?.coverPath ?? null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const coverRef = useRef<HTMLInputElement>(null);
  const cover = publicUrl("community", coverPath);

  const save = async () => {
    const username = f.username.trim().toLowerCase();
    if (!/^[a-z0-9_.]{3,24}$/.test(username)) return toast({ kind: "error", title: "Tên người dùng chưa hợp lệ", description: "3–24 ký tự: chữ thường không dấu, số, dấu _ hoặc ." });
    setBusy(true);
    try {
      const nextCard = { ...card, displayName: f.displayName.trim() || card.username, username, isPublic: f.isPublic, showOnLeaderboard: f.showOnLeaderboard };
      await updateMyCard(card.userId, nextCard);
      const nextDetails: ProfileDetails = { userId: card.userId, bio: f.bio.trim(), goal: f.goal.trim(), subjects: f.subjects, coverPath, stats: details?.stats ?? {} };
      await updateMyDetails(card.userId, { bio: nextDetails.bio, goal: nextDetails.goal, subjects: nextDetails.subjects, coverPath });
      if (nextCard.displayName !== card.displayName) updateProfile({ displayName: nextCard.displayName });
      onSaved(nextCard, nextDetails);
      toast({ kind: "success", title: "Đã lưu hồ sơ" });
      onClose();
    } catch (e) {
      toast({ kind: "error", title: "Không lưu được", description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Chỉnh sửa hồ sơ"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          <Button onClick={save} disabled={busy || uploading}>
            {busy && <Loader2 className="animate-spin" />} Lưu hồ sơ
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <div>
          <p className="mb-2 text-sm font-semibold">Ảnh bìa</p>
          <div className="relative h-32 overflow-hidden rounded-xl bg-gradient-to-r from-[#CFF1D2] via-[#BFF2F0] to-[#FFE58A] dark:from-[#16402B] dark:via-[#12403F] dark:to-[#4A3F12]">
            {cover && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover} alt="" className="absolute inset-0 size-full object-cover" />
            )}
            <div className="absolute right-2 bottom-2 flex gap-2">
              <Button size="sm" variant="outline" disabled={uploading} onClick={() => coverRef.current?.click()}>
                {uploading ? <Loader2 className="animate-spin" /> : cover ? <Camera /> : <ImagePlus />} {cover ? "Đổi ảnh bìa" : "Thêm ảnh bìa"}
              </Button>
              {cover && (
                <Button size="sm" variant="outline" aria-label="Gỡ ảnh bìa" onClick={() => setCoverPath(null)}>
                  <Trash2 />
                </Button>
              )}
            </div>
          </div>
          <input
            ref={coverRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setUploading(true);
              try {
                const blob = await shrinkImage(file, 1800);
                const path = await uploadCommunityImage(card.userId, blob, "cover");
                if (coverPath && coverPath !== details?.coverPath) void removeCommunityImage(coverPath);
                setCoverPath(path);
              } catch (err) {
                toast({ kind: "error", title: "Không tải được ảnh bìa", description: (err as Error).message });
              } finally {
                setUploading(false);
              }
            }}
          />
        </div>
        <AvatarUploader />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tên hiển thị"><Input value={f.displayName} maxLength={60} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></Field>
          <Field label="Tên người dùng (@)">
            <Input value={f.username} maxLength={24} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, "") })} />
          </Field>
        </div>
        <Field label="Giới thiệu bản thân"><Textarea value={f.bio} rows={3} maxLength={300} onChange={(e) => setF({ ...f, bio: e.target.value })} placeholder="Sinh viên năm 2, mê đọc sách và học tiếng Nhật…" /></Field>
        <Field label="Mục tiêu học tập"><Input value={f.goal} maxLength={200} onChange={(e) => setF({ ...f, goal: e.target.value })} placeholder="VD: IELTS 7.0 trước tháng 6" /></Field>
        <Field label="Môn học quan tâm">
          <TagInput value={f.subjects} onChange={(v) => setF({ ...f, subjects: v.slice(0, 12) })} suggestions={SUBJECT_SUGGESTIONS} placeholder="Gõ môn học rồi nhấn Enter" />
        </Field>
        <div className={cn("grid gap-4 rounded-xl border border-border p-4")}>
          <Switch checked={f.isPublic} onChange={(v) => setF({ ...f, isPublic: v })} label="Công khai hồ sơ" description="Người khác thấy giới thiệu, mục tiêu, thống kê học tập, thành tựu và khu vườn của bạn, và tìm được bạn trong mục Bạn học." />
          <Switch checked={f.showOnLeaderboard} onChange={(v) => setF({ ...f, showOnLeaderboard: v })} label="Hiện trên bảng xếp hạng" description="Thời gian tập trung theo tuần/tháng của bạn xuất hiện trên bảng xếp hạng cộng đồng." />
        </div>
      </div>
    </Dialog>
  );
}
