"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarCheck, Crown, Globe, KeyRound, Loader2, Lock, Medal, Plus, Search, Target, Trophy, UserCheck, UserPlus, Users } from "lucide-react";
import { useStore } from "@/store/store";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardHeader, EmptyState, Field, Input, Progress, Segmented, Select, Textarea } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  challengeBoard,
  createChallenge,
  createGroup,
  deleteChallenge,
  follow,
  joinChallenge,
  joinGroup,
  joinGroupByCode,
  leaderboard,
  leaveChallenge,
  listChallenges,
  listGroups,
  myFollowing,
  searchPeople,
  unfollow,
  updateMyCard,
  type Challenge,
  type PersonResult,
  type ProfileCard,
  type StudyGroup,
} from "@/lib/community";
import { addDaysKey, cn, fmt, parseDay } from "@/lib/utils";
import { formatDuration, publishMe, Spinner, Switch, SUBJECT_SUGGESTIONS, UserAvatar, UserLink } from "./shared";

// ---------------------------------------------------------------- Nút theo dõi

export function FollowButton({ me, target, following, onChange, size = "sm" }: { me: ProfileCard; target: string; following: boolean; onChange: (v: boolean) => void; size?: "sm" | "md" }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (target === me.userId) return null;
  return (
    <Button
      size={size}
      variant={following ? "outline" : "primary"}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          if (following) await unfollow(me.userId, target);
          else await follow(target);
          onChange(!following);
        } catch (e) {
          toast({ kind: "error", title: "Không thực hiện được", description: (e as Error).message });
        } finally {
          setBusy(false);
        }
      }}
    >
      {following ? <UserCheck /> : <UserPlus />} {following ? "Đang theo dõi" : "Theo dõi"}
    </Button>
  );
}

// ---------------------------------------------------------------- Tìm bạn học

export function PeopleTab({ me }: { me: ProfileCard }) {
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState("");
  const [rows, setRows] = useState<PersonResult[] | null>(null);
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    myFollowing(me.userId).then(setFollowing).catch(() => {});
  }, [me.userId]);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      searchPeople(q, subject)
        .then((r) => alive && (setRows(r.filter((x) => x.card.userId !== me.userId)), setError(null)))
        .catch((e) => alive && setError((e as Error).message));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, subject, me.userId]);

  return (
    <div className="space-y-4">
      {!me.isPublic && (
        <Card className="flex flex-col gap-3 border-dashed p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>Hồ sơ của bạn đang ở chế độ riêng tư nên người khác chưa tìm thấy bạn.</p>
          <PublicToggle me={me} />
        </Card>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-fg" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên, mục tiêu (vd: IELTS 7.0)…" className="pl-9" />
        </div>
        <Select value={subject} onChange={(e) => setSubject(e.target.value)} className="h-10 sm:w-52">
          <option value="">Tất cả môn học</option>
          {SUBJECT_SUGGESTIONS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </div>
      {error ? (
        <Card><EmptyState icon={<Users />} title="Không tìm được" description={error} /></Card>
      ) : rows === null ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Card><EmptyState icon={<Users />} title="Chưa tìm thấy bạn học phù hợp" description="Thử từ khóa hoặc môn học khác. Chỉ những hồ sơ công khai mới hiện ở đây." /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {rows.map(({ card, details }) => (
            <Card key={card.userId} className="flex gap-3 p-4">
              <Link href={`/u/${card.username}`} className="shrink-0">
                <UserAvatar card={card} className="size-12" />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <UserLink card={card} className="block truncate" />
                    <p className="truncate text-xs text-muted-fg">@{card.username}</p>
                  </div>
                  <FollowButton
                    me={me}
                    target={card.userId}
                    following={following.has(card.userId)}
                    onChange={(v) => setFollowing((s) => {
                      const n = new Set(s);
                      if (v) n.add(card.userId);
                      else n.delete(card.userId);
                      return n;
                    })}
                  />
                </div>
                {details.goal && <p className="mt-1.5 line-clamp-2 text-sm"><Target className="mr-1 inline size-3.5 text-primary" />{details.goal}</p>}
                <div className="mt-2 flex flex-wrap gap-1">
                  {details.subjects.slice(0, 4).map((s) => (
                    <Badge key={s}>{s}</Badge>
                  ))}
                  {details.stats.streak ? <Badge>🔥 {details.stats.streak} ngày</Badge> : null}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function PublicToggle({ me }: { me: ProfileCard }) {
  const toast = useToast();
  return (
    <Button
      size="sm"
      onClick={async () => {
        try {
          await updateMyCard(me.userId, { isPublic: true });
          publishMe({ ...me, isPublic: true });
          toast({ kind: "success", title: "Hồ sơ đã công khai" });
        } catch (e) {
          toast({ kind: "error", title: "Không cập nhật được", description: (e as Error).message });
        }
      }}
    >
      <Globe /> Công khai hồ sơ
    </Button>
  );
}

// ---------------------------------------------------------------- Nhóm học tập

export function GroupsTab({ me }: { me: ProfileCard }) {
  const toast = useToast();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [groups, setGroups] = useState<StudyGroup[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [code, setCode] = useState("");
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      listGroups(me.userId, q)
        .then((g) => alive && setGroups(g))
        .catch((e) => toast({ kind: "error", title: "Không tải được nhóm", description: (e as Error).message }));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [me.userId, q, nonce, toast]);

  const mine = groups?.filter((g) => g.isMember) ?? [];
  const others = groups?.filter((g) => !g.isMember) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-fg" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm nhóm theo tên hoặc môn học…" className="pl-9" />
        </div>
        <div className="flex gap-2">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Mã mời" className="w-32" />
          <Button
            variant="outline"
            disabled={!code.trim()}
            onClick={async () => {
              try {
                const id = await joinGroupByCode(code);
                router.push(`/community/groups/${id}`);
              } catch (e) {
                toast({ kind: "error", title: "Không vào được nhóm", description: (e as Error).message });
              }
            }}
          >
            <KeyRound /> Vào nhóm
          </Button>
          <Button onClick={() => setCreating(true)}>
            <Plus /> Tạo nhóm
          </Button>
        </div>
      </div>
      {groups === null ? (
        <Spinner />
      ) : (
        <>
          {mine.length > 0 && <GroupGrid title="Nhóm của bạn" groups={mine} me={me} onJoined={() => setNonce((n) => n + 1)} />}
          {others.length > 0 && <GroupGrid title="Khám phá nhóm" groups={others} me={me} onJoined={() => setNonce((n) => n + 1)} />}
          {groups.length === 0 && (
            <Card>
              <EmptyState icon={<Users />} title="Chưa có nhóm nào" description="Tạo nhóm đầu tiên để cùng bạn bè học, chia sẻ tài liệu và tham gia thử thách chung." action={<Button onClick={() => setCreating(true)}><Plus /> Tạo nhóm</Button>} />
            </Card>
          )}
        </>
      )}
      <CreateGroupDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function GroupGrid({ title, groups, me, onJoined }: { title: string; groups: StudyGroup[]; me: ProfileCard; onJoined: () => void }) {
  const toast = useToast();
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold tracking-wide text-muted-fg uppercase">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => (
          <Card key={g.id} className="flex flex-col p-4">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-secondary text-lg font-extrabold text-secondary-fg">{g.name.slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <Link href={`/community/groups/${g.id}`} className="block truncate font-bold hover:underline">{g.name}</Link>
                <p className="flex items-center gap-1 text-xs text-muted-fg">
                  {g.isPublic ? <Globe className="size-3" /> : <Lock className="size-3" />} {g.isPublic ? "Công khai" : "Riêng tư"} · {g.memberCount} thành viên
                </p>
              </div>
              {g.ownerId === me.userId && <Crown className="size-4 text-[#E0A100]" aria-label="Bạn là chủ nhóm" />}
            </div>
            {g.description && <p className="mt-2 line-clamp-2 text-sm text-muted-fg">{g.description}</p>}
            <div className="mt-auto flex items-center justify-between gap-2 pt-3">
              {g.subject ? <Badge>{g.subject}</Badge> : <span />}
              {g.isMember ? (
                <Link href={`/community/groups/${g.id}`} className="text-sm font-semibold text-primary hover:underline">Mở nhóm →</Link>
              ) : (
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await joinGroup(g.id);
                      toast({ kind: "success", title: `Đã tham gia “${g.name}”` });
                      onJoined();
                    } catch (e) {
                      toast({ kind: "error", title: "Không tham gia được", description: (e as Error).message });
                    }
                  }}
                >
                  Tham gia
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}

function CreateGroupDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [f, setF] = useState({ name: "", description: "", subject: "", isPublic: true });
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Tạo nhóm học tập"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          <Button
            disabled={busy || f.name.trim().length < 2}
            onClick={async () => {
              setBusy(true);
              try {
                const id = await createGroup(f);
                router.push(`/community/groups/${id}`);
              } catch (e) {
                toast({ kind: "error", title: "Không tạo được nhóm", description: (e as Error).message });
                setBusy(false);
              }
            }}
          >
            {busy && <Loader2 className="animate-spin" />} Tạo nhóm
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Tên nhóm"><Input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="VD: Ôn IELTS 7.0 mỗi tối" /></Field>
        <Field label="Môn học / chủ đề">
          <Input value={f.subject} list="subject-list" maxLength={60} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="VD: IELTS" />
          <datalist id="subject-list">{SUBJECT_SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
        </Field>
        <Field label="Giới thiệu"><Textarea value={f.description} maxLength={500} rows={3} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Nhóm học gì, lịch học chung, nội quy…" /></Field>
        <Switch checked={!f.isPublic} onChange={(v) => setF({ ...f, isPublic: !v })} label="Nhóm riêng tư" description="Chỉ vào được bằng mã mời" />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Thử thách

export function ChallengesTab({ me, groupId }: { me: ProfileCard; groupId?: string | null }) {
  const toast = useToast();
  const [items, setItems] = useState<Challenge[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [nonce, setNonce] = useState(0);
  const refresh = () => setNonce((n) => n + 1);

  useEffect(() => {
    listChallenges(me.userId, groupId)
      .then(setItems)
      .catch((e) => toast({ kind: "error", title: "Không tải được thử thách", description: (e as Error).message }));
  }, [me.userId, groupId, nonce, toast]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-fg">Mỗi ngày học đủ số phút đặt ra sẽ được tính 1 ngày hoàn thành. Thời gian lấy từ các phiên tập trung của bạn.</p>
        <Button onClick={() => setCreating(true)} className="shrink-0"><Plus /> Tạo thử thách</Button>
      </div>
      {items === null ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Card><EmptyState icon={<Trophy />} title="Chưa có thử thách nào" description="Tạo thử thách 7, 21 hoặc 30 ngày và rủ bạn bè cùng tham gia." /></Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {items.map((c) => (
            <ChallengeCard key={c.id} c={c} me={me} onChange={refresh} />
          ))}
        </div>
      )}
      <CreateChallengeDialog open={creating} onClose={() => setCreating(false)} groupId={groupId} onCreated={refresh} />
    </div>
  );
}

function ChallengeCard({ c, me, onChange }: { c: Challenge; me: ProfileCard; onChange: () => void }) {
  const toast = useToast();
  const { today } = useStore();
  const [board, setBoard] = useState<Awaited<ReturnType<typeof challengeBoard>> | null>(null);
  const end = addDaysKey(c.startDate, c.days - 1);
  const status = today < c.startDate ? "upcoming" : today > end ? "ended" : "active";
  const dayIndex = Math.min(c.days, Math.max(0, Math.round((parseDay(today).getTime() - parseDay(c.startDate).getTime()) / 86400000) + 1));

  const loadBoard = useCallback(() => {
    challengeBoard(c.id).then(setBoard).catch(() => setBoard([]));
  }, [c.id]);
  useEffect(() => {
    if (c.joined) loadBoard();
  }, [c.joined, loadBoard]);

  const mine = board?.find((b) => b.card.userId === me.userId);

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-[14px] bg-[#FFF1E8] text-[#E2622B] dark:bg-[#3A2418]">
          <span className="text-lg leading-none font-extrabold">{c.days}</span>
          <span className="text-[10px] font-bold">NGÀY</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg leading-tight font-bold">{c.title}</p>
          <p className="text-sm text-muted-fg">
            {c.dailyMinutes} phút/ngày · {fmt(parseDay(c.startDate), "dd/MM")} – {fmt(parseDay(end), "dd/MM/yyyy")} · {c.memberCount} người tham gia
          </p>
        </div>
        <Badge className={cn(status === "active" && "bg-secondary text-secondary-fg")}>{status === "active" ? `Ngày ${dayIndex}/${c.days}` : status === "upcoming" ? "Sắp bắt đầu" : "Đã kết thúc"}</Badge>
      </div>
      {c.description && <p className="mt-3 text-sm">{c.description}</p>}
      {c.joined && mine && (
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-sm">
            <span className="font-semibold">Tiến độ của bạn</span>
            <span className="text-muted-fg">{mine.daysDone}/{c.days} ngày</span>
          </div>
          <Progress value={mine.daysDone / c.days} color="#E2622B" />
          {status === "active" && (
            <p className="mt-1.5 text-xs text-muted-fg">
              Hôm nay: {formatDuration(mine.todaySeconds)} / {c.dailyMinutes} phút {mine.todaySeconds >= c.dailyMinutes * 60 ? "✅" : ""}
            </p>
          )}
        </div>
      )}
      {c.joined && board && board.length > 1 && (
        <div className="mt-4 space-y-1.5">
          <p className="text-xs font-bold tracking-wide text-muted-fg uppercase">Bảng tiến độ</p>
          {board.slice(0, 5).map((b, i) => (
            <div key={b.card.userId} className="flex items-center gap-2 text-sm">
              <span className="w-5 text-center font-bold text-muted-fg">{i + 1}</span>
              <UserAvatar card={b.card} className="size-7 text-[10px]" />
              <UserLink card={b.card} className="min-w-0 flex-1 truncate font-semibold" />
              <span className="text-muted-fg">{b.daysDone} ngày</span>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {c.joined ? (
          <>
            <Button size="sm" variant="outline" onClick={loadBoard}>Cập nhật tiến độ</Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await leaveChallenge(c.id, me.userId).catch(() => {});
                onChange();
              }}
            >
              Rời thử thách
            </Button>
          </>
        ) : (
          status !== "ended" && (
            <Button
              size="sm"
              onClick={async () => {
                try {
                  await joinChallenge(c.id);
                  toast({ kind: "success", title: "Đã tham gia thử thách. Cố lên! 💪" });
                  onChange();
                } catch (e) {
                  toast({ kind: "error", title: "Không tham gia được", description: (e as Error).message });
                }
              }}
            >
              <CalendarCheck /> Tham gia
            </Button>
          )
        )}
        {c.createdBy === me.userId && (
          <Button
            size="sm"
            variant="ghost"
            className="text-danger"
            onClick={async () => {
              await deleteChallenge(c.id).catch(() => {});
              onChange();
            }}
          >
            Xóa
          </Button>
        )}
      </div>
    </Card>
  );
}

function CreateChallengeDialog({ open, onClose, groupId, onCreated }: { open: boolean; onClose: () => void; groupId?: string | null; onCreated: () => void }) {
  const toast = useToast();
  const { today } = useStore();
  const [f, setF] = useState({ title: "", description: "", days: "21", dailyMinutes: 30, startDate: today });
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Tạo thử thách học tập"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          <Button
            disabled={busy || f.title.trim().length < 2}
            onClick={async () => {
              setBusy(true);
              try {
                await createChallenge({ ...f, days: Number(f.days), groupId });
                toast({ kind: "success", title: "Đã tạo thử thách" });
                onCreated();
                onClose();
                setF({ ...f, title: "", description: "" });
              } catch (e) {
                toast({ kind: "error", title: "Không tạo được", description: (e as Error).message });
              } finally {
                setBusy(false);
              }
            }}
          >
            Tạo thử thách
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Tên thử thách"><Input value={f.title} maxLength={80} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="VD: 21 ngày học từ vựng" /></Field>
        <Field label="Thời lượng">
          <Segmented value={f.days} onChange={(v) => setF({ ...f, days: v })} options={[{ value: "7", label: "7 ngày" }, { value: "21", label: "21 ngày" }, { value: "30", label: "30 ngày" }]} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Số phút mỗi ngày"><Input type="number" min={5} max={600} value={f.dailyMinutes} onChange={(e) => setF({ ...f, dailyMinutes: Math.max(5, Math.min(600, Number(e.target.value) || 5)) })} /></Field>
          <Field label="Ngày bắt đầu"><Input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value || today })} /></Field>
        </div>
        <Field label="Mô tả"><Textarea value={f.description} maxLength={500} rows={2} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Luật chơi, phần thưởng tinh thần…" /></Field>
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Bảng xếp hạng

export function LeaderboardTab({ me }: { me: ProfileCard }) {
  const toast = useToast();
  const { today, data } = useStore();
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [rows, setRows] = useState<{ card: ProfileCard; seconds: number }[] | null>(null);
  const since = useMemo(() => {
    if (period === "month") return today.slice(0, 8) + "01";
    const d = parseDay(today);
    const dow = (d.getDay() - data.profile.weekStartsOn + 7) % 7;
    return addDaysKey(today, -dow);
  }, [period, today, data.profile.weekStartsOn]);

  useEffect(() => {
    let alive = true;
    leaderboard(since)
      .then((r) => alive && setRows(r))
      .catch((e) => toast({ kind: "error", title: "Không tải được bảng xếp hạng", description: (e as Error).message }));
    return () => {
      alive = false;
    };
  }, [since, me.showOnLeaderboard, toast]);

  const medal = ["#E0A100", "#9AA5B1", "#C27C4A"];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Card>
        <CardHeader
          title={period === "week" ? "Bảng xếp hạng tuần" : "Bảng xếp hạng tháng"}
          icon={<Medal />}
          tone="#E0A100"
          subtitle={`Tính từ ${fmt(parseDay(since), "dd/MM")} theo thời gian tập trung`}
          action={<Segmented value={period} onChange={setPeriod} options={[{ value: "week", label: "Tuần" }, { value: "month", label: "Tháng" }]} />}
        />
        <div className="px-3 pb-4">
          {rows === null ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <EmptyState icon={<Trophy />} title="Chưa có ai trên bảng xếp hạng" description="Bật “Hiện tôi trên bảng xếp hạng” và hoàn thành một phiên tập trung để mở màn nhé." />
          ) : (
            rows.map((r, i) => (
              <div key={r.card.userId} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5", r.card.userId === me.userId && "bg-secondary/60")}>
                <span className="flex w-7 justify-center text-base font-extrabold" style={{ color: medal[i] }}>
                  {i < 3 ? <Medal className="size-5" /> : i + 1}
                </span>
                <UserAvatar card={r.card} className="size-9" />
                <div className="min-w-0 flex-1">
                  <UserLink card={r.card} className="block truncate" />
                  <p className="truncate text-xs text-muted-fg">@{r.card.username}</p>
                </div>
                <span className="text-sm font-bold tabular-nums">{formatDuration(r.seconds)}</span>
              </div>
            ))
          )}
        </div>
      </Card>
      <Card className="h-fit p-5">
        <p className="font-bold">Tham gia bảng xếp hạng</p>
        <p className="mt-1 text-sm text-muted-fg">Hoàn toàn tự nguyện. Khi bật, mọi người thấy tên, ảnh đại diện và tổng thời gian tập trung của bạn trong tuần/tháng.</p>
        <div className="mt-3">
          <Switch
            checked={me.showOnLeaderboard}
            onChange={async (v) => {
              try {
                await updateMyCard(me.userId, { showOnLeaderboard: v });
                publishMe({ ...me, showOnLeaderboard: v });
              } catch (e) {
                toast({ kind: "error", title: "Không cập nhật được", description: (e as Error).message });
              }
            }}
            label="Hiện tôi trên bảng xếp hạng"
          />
        </div>
      </Card>
    </div>
  );
}
