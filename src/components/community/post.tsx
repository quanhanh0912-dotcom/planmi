"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Ban,
  Flag,
  Flame,
  Flower2,
  Heart,
  ImagePlus,
  Link2,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Send,
  Timer,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { useStore } from "@/store/store";
import { Button } from "@/components/ui/button";
import { Card, Select, Textarea } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/dialog";
import { MenuItem, Popover } from "@/components/ui/popover";
import { useToast } from "@/components/ui/toast";
import { GardenScene, exportScenePng } from "@/components/garden/garden-scene";
import { ACHIEVEMENTS, TONE_COLOR } from "@/lib/achievements";
import {
  addComment,
  block,
  createPost,
  deleteComment,
  deletePost,
  listComments,
  publicUrl,
  report,
  setLike,
  setSave,
  shrinkImage,
  type Comment,
  type Post,
  type PostKind,
  type ProfileCard,
} from "@/lib/community";
import { cn } from "@/lib/utils";
import { formatDuration, timeAgo, useMyGardenObjects, UserAvatar, UserLink } from "./shared";

// ---------------------------------------------------------------- Khối nội dung đặc biệt

function KindBlock({ post }: { post: Post }) {
  const m = post.meta as Record<string, number | string | undefined>;
  if (post.kind === "focus")
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-secondary/70 p-4">
        <span className="flex size-12 items-center justify-center rounded-xl bg-card text-primary">
          <Timer className="size-6" />
        </span>
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted-fg uppercase">{(m.label as string) || "Thời gian học hôm nay"}</p>
          <p className="text-2xl font-extrabold">{formatDuration(Number(m.seconds) || 0)}</p>
          {m.sessions ? <p className="text-sm text-muted-fg">{m.sessions} phiên tập trung</p> : null}
        </div>
      </div>
    );
  if (post.kind === "streak")
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-[#FFF1E8] p-4 dark:bg-[#3A2418]">
        <span className="flex size-12 items-center justify-center rounded-xl bg-card text-[#FF7036]">
          <Flame className="size-6" />
        </span>
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted-fg uppercase">Chuỗi ngày học</p>
          <p className="text-2xl font-extrabold">{Number(m.days) || 0} ngày liên tiếp</p>
        </div>
      </div>
    );
  if (post.kind === "achievement") {
    const a = ACHIEVEMENTS.find((x) => x.id === m.id);
    if (!a) return null;
    return (
      <div className="flex items-center gap-3 rounded-2xl p-4" style={{ background: `color-mix(in srgb, ${TONE_COLOR[a.tone]} 14%, transparent)` }}>
        <span className="flex size-12 items-center justify-center rounded-xl bg-card text-2xl">{a.icon}</span>
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted-fg uppercase">Thành tựu mới</p>
          <p className="text-xl font-extrabold">{a.name}</p>
          <p className="text-sm text-muted-fg">{a.description}</p>
        </div>
      </div>
    );
  }
  return null;
}

// ---------------------------------------------------------------- Bài viết

export function PostCard({ post, me, onChange, onRemove, canModerate }: { post: Post; me: ProfileCard; onChange: (p: Post) => void; onRemove: (id: string) => void; canModerate?: boolean }) {
  const toast = useToast();
  const [showComments, setShowComments] = useState(false);
  const [reporting, setReporting] = useState(false);
  const mine = post.userId === me.userId;
  const img = publicUrl("community", post.imagePath);

  const toggleLike = async () => {
    const next = { ...post, liked: !post.liked, likeCount: post.likeCount + (post.liked ? -1 : 1) };
    onChange(next);
    try {
      await setLike(post.id, me.userId, next.liked);
    } catch (e) {
      onChange(post);
      toast({ kind: "error", title: "Không thích được bài viết", description: (e as Error).message });
    }
  };
  const toggleSave = async () => {
    onChange({ ...post, saved: !post.saved });
    try {
      await setSave(post.id, me.userId, !post.saved);
      toast({ kind: "info", title: post.saved ? "Đã bỏ lưu" : "Đã lưu bài viết" });
    } catch (e) {
      onChange(post);
      toast({ kind: "error", title: "Không lưu được", description: (e as Error).message });
    }
  };
  const share = async () => {
    const url = `${location.origin}/community/post/${post.id}`;
    try {
      if (navigator.share) await navigator.share({ url, title: "Bài viết trên Planmi" });
      else {
        await navigator.clipboard.writeText(url);
        toast({ kind: "success", title: "Đã sao chép liên kết bài viết" });
      }
    } catch {
      /* người dùng hủy */
    }
  };

  return (
    <Card className="overflow-hidden" data-post={post.id}>
      <div className="flex items-start gap-3 px-5 pt-5">
        <Link href={post.author ? `/u/${post.author.username}` : "#"} className="shrink-0">
          <UserAvatar card={post.author} className="size-11" />
        </Link>
        <div className="min-w-0 flex-1">
          <UserLink card={post.author} className="text-[15px]" />
          <p className="text-xs text-muted-fg">
            @{post.author?.username} · <Link href={`/community/post/${post.id}`} className="hover:underline">{timeAgo(post.createdAt)}</Link>
          </p>
        </div>
        <Popover
          align="end"
          trigger={({ toggle }) => (
            <button onClick={toggle} aria-label="Tùy chọn bài viết" className="rounded-lg p-1.5 text-muted-fg hover:bg-card-muted">
              <MoreHorizontal className="size-5" />
            </button>
          )}
        >
          {(close) => (
            <>
              <MenuItem icon={<Link2 />} onClick={() => (close(), void share())}>Chia sẻ liên kết</MenuItem>
              {(mine || canModerate) && (
                <MenuItem
                  icon={<Trash2 />}
                  className="text-danger"
                  onClick={async () => {
                    close();
                    try {
                      await deletePost(post);
                      onRemove(post.id);
                      toast({ kind: "info", title: "Đã xóa bài viết" });
                    } catch (e) {
                      toast({ kind: "error", title: "Không xóa được", description: (e as Error).message });
                    }
                  }}
                >
                  Xóa bài viết
                </MenuItem>
              )}
              {!mine && (
                <>
                  <MenuItem icon={<Flag />} onClick={() => (close(), setReporting(true))}>Báo cáo</MenuItem>
                  <MenuItem
                    icon={<Ban />}
                    className="text-danger"
                    onClick={async () => {
                      close();
                      try {
                        await block(me.userId, post.userId);
                        onRemove(post.id);
                        toast({ kind: "info", title: `Đã chặn ${post.author?.displayName ?? "người dùng"}`, description: "Bạn sẽ không thấy nội dung của nhau nữa. Bỏ chặn trong Cài đặt." });
                      } catch (e) {
                        toast({ kind: "error", title: "Không chặn được", description: (e as Error).message });
                      }
                    }}
                  >
                    Chặn {post.author?.displayName}
                  </MenuItem>
                </>
              )}
            </>
          )}
        </Popover>
      </div>
      <div className="space-y-3 px-5 pt-3">
        {post.body && <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">{post.body}</p>}
        <KindBlock post={post} />
      </div>
      {img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" loading="lazy" className="mt-3 max-h-[520px] w-full bg-card-muted object-contain" />
      )}
      <div className="flex items-center gap-1 border-t border-border px-3 py-1.5 mt-3">
        <ActionBtn active={post.liked} onClick={toggleLike} label="Thích" activeClass="text-[#E5484D]">
          <Heart className={cn(post.liked && "fill-current")} /> {post.likeCount || ""}
        </ActionBtn>
        <ActionBtn onClick={() => setShowComments((v) => !v)} label="Bình luận">
          <MessageCircle /> {post.commentCount || ""}
        </ActionBtn>
        <ActionBtn onClick={share} label="Chia sẻ">
          <Send />
        </ActionBtn>
        <span className="flex-1" />
        <ActionBtn active={post.saved} onClick={toggleSave} label={post.saved ? "Bỏ lưu" : "Lưu"} activeClass="text-primary">
          <Bookmark className={cn(post.saved && "fill-current")} />
        </ActionBtn>
      </div>
      {showComments && <Comments post={post} me={me} onCount={(n) => onChange({ ...post, commentCount: n })} />}
      <ReportDialog open={reporting} onClose={() => setReporting(false)} type="post" id={post.id} />
    </Card>
  );
}

function ActionBtn({ children, onClick, label, active, activeClass }: { children: React.ReactNode; onClick: () => void; label: string; active?: boolean; activeClass?: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-muted-fg transition-colors hover:bg-card-muted [&_svg]:size-[18px]",
        active && activeClass,
      )}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- Bình luận

function Comments({ post, me, onCount }: { post: Post; me: ProfileCard; onCount: (n: number) => void }) {
  const toast = useToast();
  const [items, setItems] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    listComments(post.id)
      .then((c) => alive && setItems(c))
      .catch((e) => {
        if (!alive) return;
        setItems([]);
        toast({ kind: "error", title: "Không tải được bình luận", description: (e as Error).message });
      });
    return () => {
      alive = false;
    };
  }, [post.id, toast]);
  const submit = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const c = await addComment(post.id, text);
      const next = [...(items ?? []), c];
      setItems(next);
      onCount(next.length);
      setText("");
    } catch (e) {
      toast({ kind: "error", title: "Không gửi được bình luận", description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 border-t border-border bg-card-muted/40 px-5 py-4">
      {items === null ? (
        <Loader2 className="mx-auto size-5 animate-spin text-muted-fg" />
      ) : (
        items.map((c) => (
          <div key={c.id} className="group flex gap-2.5">
            <UserAvatar card={c.author} className="size-8 text-[11px]" />
            <div className="min-w-0 flex-1">
              <div className="inline-block max-w-full rounded-2xl bg-card px-3.5 py-2 shadow-soft">
                <UserLink card={c.author} className="text-sm" />
                <p className="text-sm break-words whitespace-pre-wrap">{c.body}</p>
              </div>
              <div className="mt-0.5 flex gap-3 px-2 text-xs text-muted-fg">
                <span>{timeAgo(c.createdAt)}</span>
                {(c.userId === me.userId || post.userId === me.userId) && (
                  <button
                    className="font-semibold hover:text-danger"
                    onClick={async () => {
                      await deleteComment(c.id).catch(() => {});
                      const next = items.filter((x) => x.id !== c.id);
                      setItems(next);
                      onCount(next.length);
                    }}
                  >
                    Xóa
                  </button>
                )}
              </div>
            </div>
          </div>
        ))
      )}
      <div className="flex items-end gap-2">
        <UserAvatar card={me} className="size-8 text-[11px]" />
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          rows={1}
          maxLength={1000}
          placeholder="Viết bình luận…"
          className="min-h-10 flex-1 resize-none py-2"
        />
        <Button size="icon" onClick={submit} disabled={busy || !text.trim()} aria-label="Gửi bình luận">
          {busy ? <Loader2 className="animate-spin" /> : <Send />}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Báo cáo

const REASONS = ["Spam hoặc quảng cáo", "Nội dung xúc phạm, quấy rối", "Thông tin sai lệch", "Nội dung không phù hợp", "Lý do khác"];

export function ReportDialog({ open, onClose, type, id }: { open: boolean; onClose: () => void; type: "post" | "comment" | "user" | "group" | "room"; id: string }) {
  const toast = useToast();
  const [reason, setReason] = useState(REASONS[0]);
  const [detail, setDetail] = useState("");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Báo cáo nội dung"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          <Button
            variant="danger"
            onClick={async () => {
              try {
                await report(type, id, detail.trim() ? `${reason}: ${detail.trim()}` : reason);
                toast({ kind: "success", title: "Đã gửi báo cáo", description: "Cảm ơn bạn đã giúp cộng đồng Planmi an toàn hơn." });
                onClose();
              } catch (e) {
                toast({ kind: "error", title: "Không gửi được báo cáo", description: (e as Error).message });
              }
            }}
          >
            <Flag /> Gửi báo cáo
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Select value={reason} onChange={(e) => setReason(e.target.value)}>
          {REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
        <Textarea value={detail} onChange={(e) => setDetail(e.target.value)} rows={3} maxLength={400} placeholder="Mô tả thêm (không bắt buộc)" />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Soạn bài viết

export function Composer({ me, groupId, onPosted }: { me: ProfileCard; groupId?: string | null; onPosted: (p: Post) => void }) {
  const { derived, data, today, pref } = useStore();
  const toast = useToast();
  const [text, setText] = useState("");
  const [image, setImage] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [kind, setKind] = useState<PostKind>("text");
  const [meta, setMeta] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [pickAch, setPickAch] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const gardenRef = useRef<SVGSVGElement>(null);
  const objects = useMyGardenObjects();

  const setImg = (b: Blob | null) => {
    if (preview) URL.revokeObjectURL(preview);
    setImage(b);
    setPreview(b ? URL.createObjectURL(b) : null);
  };
  const reset = () => {
    setText("");
    setImg(null);
    setKind("text");
    setMeta({});
  };

  const todaySessions = data.focusSessions.filter((s) => s.localDate === today);
  const todaySeconds = todaySessions.reduce((a, s) => a + s.focusSeconds, 0);
  const unlocked = derived.achievements.filter((a) => a.unlocked);

  const shareFocus = () => {
    setKind("focus");
    setMeta({ seconds: todaySeconds, sessions: todaySessions.length, label: "Thời gian học hôm nay" });
    if (!text) setText(todaySeconds ? "Hôm nay mình đã tập trung được kha khá, cùng cố gắng nhé! 💪" : "Bắt đầu học thôi nào! 📚");
  };
  const shareStreak = () => {
    setKind("streak");
    setMeta({ days: derived.streak.current });
    if (!text) setText(`Giữ chuỗi học ${derived.streak.current} ngày rồi 🔥`);
  };
  const shareGarden = async () => {
    if (!gardenRef.current) return;
    try {
      const blob = await exportScenePng(gardenRef.current, 1.5);
      setImg(blob);
      setKind("garden");
      setMeta({ trees: derived.treeCount });
      if (!text) setText(`Khu vườn của mình đã có ${derived.treeCount} cây 🌳`);
    } catch {
      toast({ kind: "error", title: "Không chụp được khu vườn" });
    }
  };

  const submit = async () => {
    if (!text.trim() && !image && kind === "text") return;
    setBusy(true);
    try {
      const p = await createPost(me.userId, { kind, body: text, image, meta, groupId });
      onPosted(p);
      reset();
    } catch (e) {
      toast({ kind: "error", title: "Không đăng được bài", description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const draft: Post = { id: "draft", userId: me.userId, kind, body: "", imagePath: null, meta, groupId: null, createdAt: "", author: me, likeCount: 0, commentCount: 0, liked: false, saved: false };

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex gap-3">
        <UserAvatar card={me} className="size-11" />
        <div className="min-w-0 flex-1 space-y-3">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={text ? 3 : 2}
            maxLength={2000}
            placeholder={groupId ? "Chia sẻ với nhóm…" : `${me.displayName} ơi, hôm nay bạn học gì?`}
            className="resize-none border-0 bg-card-muted/60 px-4 py-3 text-[15px] focus:ring-0"
          />
          {kind !== "text" && kind !== "garden" && (
            <div className="relative">
              <KindBlock post={draft} />
              <button aria-label="Bỏ đính kèm" onClick={() => (setKind("text"), setMeta({}))} className="absolute top-2 right-2 rounded-full bg-card p-1 shadow-soft">
                <X className="size-4" />
              </button>
            </div>
          )}
          {preview && (
            <div className="relative w-fit">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Ảnh đính kèm" className="max-h-64 rounded-xl border border-border" />
              <button aria-label="Bỏ ảnh" onClick={() => (setImg(null), kind === "garden" && (setKind("text"), setMeta({})))} className="absolute top-2 right-2 rounded-full bg-card p-1 shadow-soft">
                <X className="size-4" />
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Chip onClick={() => fileRef.current?.click()} icon={<ImagePlus />}>Ảnh</Chip>
              <Chip onClick={shareFocus} icon={<Timer />}>Thời gian học</Chip>
              <Chip onClick={shareStreak} icon={<Flame />}>Streak</Chip>
              <Chip onClick={shareGarden} icon={<Flower2 />}>Khu vườn</Chip>
              <Chip onClick={() => setPickAch(true)} icon={<Trophy />}>Thành tựu</Chip>
            </div>
            <Button className="ml-auto" onClick={submit} disabled={busy || (!text.trim() && !image && kind === "text")}>
              {busy ? <Loader2 className="animate-spin" /> : <Send />} Đăng
            </Button>
          </div>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          if (f.size > 15 * 1024 * 1024) return toast({ kind: "error", title: "Ảnh quá lớn (tối đa 15 MB)" });
          try {
            setImg(await shrinkImage(f, 1600));
            if (kind === "garden") setKind("text");
          } catch {
            toast({ kind: "error", title: "Không đọc được ảnh" });
          }
        }}
      />
      <div aria-hidden className="pointer-events-none fixed -left-[5000px] top-0 w-[1000px]">
        <GardenScene ref={gardenRef} themeId={pref("gardenTheme")} objects={objects} className="block h-auto w-full" />
      </div>
      <Dialog open={pickAch} onClose={() => setPickAch(false)} title="Chia sẻ thành tựu" size="sm">
        {unlocked.length === 0 ? (
          <p className="text-sm text-muted-fg">Bạn chưa mở khóa thành tựu nào. Hoàn thành một phiên tập trung để nhận “Bước đầu tiên” nhé!</p>
        ) : (
          <div className="grid gap-2">
            {unlocked.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  setKind("achievement");
                  setMeta({ id: a.id });
                  if (!text) setText(`Vừa mở khóa thành tựu “${a.name}” ${a.icon}`);
                  setPickAch(false);
                }}
                className="flex items-center gap-3 rounded-xl border border-border p-3 text-left hover:bg-card-muted"
              >
                <span className="text-2xl">{a.icon}</span>
                <span>
                  <span className="block font-bold">{a.name}</span>
                  <span className="text-sm text-muted-fg">{a.description}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </Dialog>
    </Card>
  );
}

function Chip({ children, icon, onClick }: { children: React.ReactNode; icon: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-[13px] font-semibold text-fg hover:bg-card-muted [&_svg]:size-4 [&_svg]:text-primary">
      {icon}
      {children}
    </button>
  );
}
