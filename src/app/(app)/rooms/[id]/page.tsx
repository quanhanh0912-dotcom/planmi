"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Coffee, Copy, Crown, DoorOpen, Flag, Globe, Lock, Pause, Play, RotateCcw, Settings2, Target, Timer, Trash2, Users, VideoOff } from "lucide-react";
import { useStore } from "@/store/store";
import { useFocus } from "@/components/focus/focus-provider";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardHeader, EmptyState, Field, Input, Progress, Textarea } from "@/components/ui/primitives";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { CommunityGate, formatDuration, Spinner, Switch, UserAvatar, UserLink } from "@/components/community/shared";
import { ReportDialog } from "@/components/community/post";
import {
  deleteRoom,
  getCards,
  getRoom,
  inviteCode,
  isOnline,
  joinRoom,
  leaveRoom,
  roomHeartbeat,
  roomMembers,
  roomStats,
  roomTimer,
  subscribeRoom,
  updateRoom,
  type ProfileCard,
  type Room,
  type RoomMember,
} from "@/lib/community";
import { coinsForSession, MIN_REWARD_SECONDS } from "@/lib/logic";
import { cn, dateKey, formatClock, nowISO, uid } from "@/lib/utils";

export default function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Link href="/rooms" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-fg hover:text-fg">
        <ArrowLeft className="size-4" /> Phòng học chung
      </Link>
      <CommunityGate feature="Phòng học chung">{(me) => <RoomBody id={id} me={me} />}</CommunityGate>
    </div>
  );
}

const STATUS_LABEL: Record<RoomMember["status"], string> = { focusing: "Đang tập trung", break: "Đang giải lao", idle: "Đang chờ", away: "Vắng mặt" };
const STATUS_COLOR: Record<RoomMember["status"], string> = { focusing: "#2F9E5B", break: "#E0A100", idle: "#8A9A90", away: "#8A9A90" };

function RoomBody({ id, me }: { id: string; me: ProfileCard }) {
  const toast = useToast();
  const router = useRouter();
  const { tz, addFocusSession } = useStore();
  const focus = useFocus();
  const [room, setRoom] = useState<Room | null | undefined>(undefined);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [cards, setCards] = useState<Map<string, ProfileCard>>(new Map());
  const [stats, setStats] = useState<{ userId: string; totalSeconds: number; todaySeconds: number }[]>([]);
  const [code, setCode] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [statusText, setStatusText] = useState("");
  const [settings, setSettings] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [myFocusMs, setMyFocusMs] = useState(0);

  const isMember = members.some((m) => m.userId === me.userId);
  const isOwner = room?.ownerId === me.userId;
  const canControl = !!room && (room.anyoneControls || isOwner);
  const personalBusy = focus.state.status !== "idle";

  // ---------------------------------------------------------- tải dữ liệu
  const load = useCallback(async () => {
    try {
      const r = await getRoom(id);
      setRoom(r);
      if (!r) return;
      const ms = await roomMembers(id);
      setMembers(ms);
      setCards(await getCards(ms.map((m) => m.userId)));
      setStats(await roomStats(id, dateKey(new Date(), tz)).catch(() => []));
    } catch (e) {
      setRoom(null);
      toast({ kind: "error", title: "Không tải được phòng", description: (e as Error).message });
    }
  }, [id, tz, toast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const debounced = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void load(), 250);
    };
    let unsub: (() => void) | null = null;
    try {
      unsub = subscribeRoom(id, debounced);
    } catch {
      /* realtime không khả dụng: dùng polling */
    }
    const poll = setInterval(() => void load(), 15_000);
    return () => {
      unsub?.();
      clearInterval(poll);
      if (timer) clearTimeout(timer);
    };
  }, [id, load]);

  useEffect(() => {
    if (isMember) inviteCode("room", id).then(setCode).catch(() => {});
  }, [isMember, id]);

  // ---------------------------------------------------------- đồng hồ chung
  const endsAt = room?.timerEndsAt ? new Date(room.timerEndsAt).getTime() : null;
  const paused = room?.timerPausedMs != null;
  const phase = room?.timerPhase ?? "idle";
  const totalMs = phase === "break" ? (room?.breakMinutes ?? 5) * 60_000 : (room?.focusMinutes ?? 25) * 60_000;
  const remaining = phase === "idle" ? totalMs : paused ? room!.timerPausedMs! : Math.max(0, (endsAt ?? now) - now);
  const running = phase !== "idle" && !paused;

  // Theo dõi thời gian tập trung của tôi trong vòng hiện tại để ghi nhận phiên
  const track = useRef<{ round: number; ms: number; last: number; planned: number }>({ round: -1, ms: 0, last: 0, planned: 0 });
  const advancing = useRef(-1);
  const roomRef = useRef(room);
  const memberRef = useRef(isMember);
  const busyRef = useRef(personalBusy);
  useEffect(() => {
    roomRef.current = room;
    memberRef.current = isMember;
    busyRef.current = personalBusy;
  });

  const flush = useCallback(
    (completed: boolean) => {
      const t = track.current;
      const r = roomRef.current;
      const ms = t.ms;
      t.ms = 0;
      setMyFocusMs(0);
      if (!r || ms < 60_000 || busyRef.current) return;
      const end = Date.now();
      const focusSeconds = Math.round(ms / 1000);
      const eligible = completed && focusSeconds >= MIN_REWARD_SECONDS;
      const ok = addFocusSession({
        id: uid(),
        mode: "pomodoro",
        startedAt: new Date(end - ms).toISOString(),
        endedAt: new Date(end).toISOString(),
        focusSeconds,
        plannedSeconds: Math.round(t.planned / 1000),
        completed,
        taskId: null,
        subject: r.name.slice(0, 60),
        seed: "oak",
        plantedSpecies: eligible ? "oak" : null,
        coinsEarned: coinsForSession(focusSeconds, completed),
        localDate: dateKey(new Date(end), tz),
        createdAt: nowISO(),
        roomId: r.id,
      });
      if (ok && eligible) toast({ kind: "success", title: "Hoàn thành phiên học chung 🌳", description: `+${formatDuration(focusSeconds)} học cùng nhau, đã trồng 1 cây.` });
    },
    [addFocusSession, tz, toast],
  );

  useEffect(() => {
    const tr0 = track.current;
    const tick = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const r = roomRef.current;
      if (!r) return;
      const tr = track.current;
      // Vòng mới → ghi nhận vòng tập trung trước đó
      if (tr.round !== r.timerRound) {
        if (tr.ms > 0) flush(tr.ms >= tr.planned * 0.9);
        tr.round = r.timerRound;
        tr.planned = r.focusMinutes * 60_000;
        tr.last = t;
      }
      const isRunningFocus = r.timerPhase === "focus" && r.timerPausedMs == null && r.timerEndsAt && new Date(r.timerEndsAt).getTime() > t;
      if (isRunningFocus && memberRef.current) {
        tr.ms += Math.min(2000, Math.max(0, t - tr.last));
        setMyFocusMs(tr.ms);
      }
      tr.last = t;
      // Hết giờ → chuyển pha (máy nào cũng gọi được, máy chủ chỉ chuyển 1 lần)
      if (memberRef.current && r.timerPhase !== "idle" && r.timerPausedMs == null && r.timerEndsAt && new Date(r.timerEndsAt).getTime() <= t && advancing.current !== r.timerRound) {
        advancing.current = r.timerRound;
        roomTimer(r.id, "advance", r.timerRound)
          .then((nr) => setRoom(nr))
          .catch(() => {});
      }
    }, 1000);
    return () => {
      clearInterval(tick);
      // Rời trang giữa chừng: ghi nhận phần đã học (chưa hoàn thành)
      if (tr0.ms > 0) flush(false);
    };
  }, [flush]);

  // ---------------------------------------------------------- trạng thái của tôi
  const myStatus: RoomMember["status"] = phase === "focus" && running ? "focusing" : phase === "break" && running ? "break" : "idle";
  const savedText = members.find((m) => m.userId === me.userId)?.statusText ?? "";
  useEffect(() => {
    if (!isMember) return;
    void roomHeartbeat(id, me.userId, myStatus, statusText || savedText);
    const t = setInterval(() => void roomHeartbeat(id, me.userId, myStatus, statusText || savedText), 25_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMember, id, me.userId, myStatus]);

  useEffect(() => {
    const away = () => {
      if (memberRef.current) void roomHeartbeat(id, me.userId, "away", "");
    };
    window.addEventListener("pagehide", away);
    return () => window.removeEventListener("pagehide", away);
  }, [id, me.userId]);

  const control = async (action: "start" | "pause" | "resume" | "reset") => {
    try {
      setRoom(await roomTimer(id, action));
    } catch (e) {
      toast({ kind: "error", title: "Không điều khiển được đồng hồ", description: (e as Error).message });
    }
  };

  if (room === undefined) return <Spinner />;
  if (room === null)
    return (
      <Card>
        <EmptyState icon={<VideoOff />} title="Không tìm thấy phòng" description="Phòng có thể đã bị xóa, hoặc là phòng riêng tư cần mã mời." />
      </Card>
    );

  const online = members.filter((m) => isOnline(m, now));
  const offline = members.filter((m) => !isOnline(m, now));
  const todayTotal = stats.reduce((a, s) => a + s.todaySeconds, 0);
  const goalPct = room.goalMinutes ? todayTotal / 60 / room.goalMinutes : 0;
  const progress = phase === "idle" ? 0 : 1 - remaining / totalMs;
  const R = 130;
  const C = 2 * Math.PI * R;
  const ringColor = phase === "break" ? "#E0A100" : "#2F9E5B";

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-[26px] leading-tight font-extrabold">{room.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-fg">
              {room.isPublic ? <Globe className="size-4" /> : <Lock className="size-4" />} {room.isPublic ? "Phòng công khai" : "Phòng riêng tư"} ·
              <span className="inline-flex items-center gap-1 font-semibold text-fg">
                <span className="size-2 rounded-full bg-[#2F9E5B]" /> {online.length} đang trong phòng
              </span>
              · {members.length}/{room.maxMembers} thành viên
            </p>
            {room.description && <p className="mt-2 text-[15px]">{room.description}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {isMember ? (
              <>
                {code && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await navigator.clipboard.writeText(`${location.origin}/rooms/join/${code}`).catch(() => {});
                      toast({ kind: "success", title: "Đã sao chép link mời", description: `Hoặc gửi mã: ${code}` });
                    }}
                  >
                    <Copy /> Mời bạn bè
                  </Button>
                )}
                {isOwner && (
                  <Button size="sm" variant="outline" onClick={() => setSettings(true)}>
                    <Settings2 /> Cài đặt
                  </Button>
                )}
                {!isOwner && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      flush(false);
                      await leaveRoom(id, me.userId).catch(() => {});
                      router.push("/rooms");
                    }}
                  >
                    <DoorOpen /> Rời phòng
                  </Button>
                )}
                {!isOwner && (
                  <Button size="sm" variant="ghost" aria-label="Báo cáo phòng" onClick={() => setReporting(true)}>
                    <Flag />
                  </Button>
                )}
              </>
            ) : (
              <Button
                onClick={async () => {
                  try {
                    await joinRoom(id);
                    toast({ kind: "success", title: "Đã vào phòng. Chúc bạn học tốt! 📚" });
                    void load();
                  } catch (e) {
                    toast({ kind: "error", title: "Không vào được phòng", description: (e as Error).message });
                  }
                }}
              >
                <DoorOpen /> Vào phòng học
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] [&>*]:min-w-0">
        <Card className="flex flex-col items-center px-5 py-7">
          <Badge
            color={phase === "idle" ? undefined : ringColor}
            variant={phase === "idle" ? "outline" : "soft"}
            className="px-3 py-1 text-sm"
          >
            {phase === "focus" ? <Timer className="size-4" /> : phase === "break" ? <Coffee className="size-4" /> : <Timer className="size-4" />}
            {phase === "focus" ? "Tập trung" : phase === "break" ? "Giải lao" : "Chưa bắt đầu"}
            {paused && " · tạm dừng"}
          </Badge>
          <div className="relative mt-5 w-full max-w-[300px]">
            <svg viewBox="0 0 300 300" className="block w-full -rotate-90">
              <circle cx="150" cy="150" r={R} fill="none" stroke="var(--color-secondary)" strokeWidth="14" />
              <circle cx="150" cy="150" r={R} fill="none" stroke={ringColor} strokeWidth="14" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="tabular text-[56px] leading-none font-semibold tracking-tight">{formatClock(Math.ceil(remaining / 1000))}</span>
              <span className="mt-2 text-sm text-muted-fg">
                {room.focusMinutes} phút học · {room.breakMinutes} phút nghỉ
              </span>
            </div>
          </div>
          {isMember ? (
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {phase === "idle" ? (
                <Button size="lg" disabled={!canControl} onClick={() => control("start")}>
                  <Play /> Bắt đầu học chung
                </Button>
              ) : (
                <>
                  {paused ? (
                    <Button size="lg" disabled={!canControl} onClick={() => control("resume")}>
                      <Play /> Tiếp tục
                    </Button>
                  ) : (
                    <Button size="lg" variant="secondary" disabled={!canControl} onClick={() => control("pause")}>
                      <Pause /> Tạm dừng
                    </Button>
                  )}
                  <Button size="lg" variant="outline" disabled={!canControl} onClick={() => control("reset")}>
                    <RotateCcw /> Đặt lại
                  </Button>
                </>
              )}
            </div>
          ) : (
            <p className="mt-6 text-sm text-muted-fg">Vào phòng để học cùng mọi người.</p>
          )}
          {isMember && !canControl && <p className="mt-2 text-xs text-muted-fg">Chỉ chủ phòng điều khiển đồng hồ.</p>}
          {isMember && personalBusy && (
            <p className="mt-3 max-w-sm rounded-xl bg-[#FFF4D6] px-3 py-2 text-center text-sm text-[#6B5200] dark:bg-[#3A3214] dark:text-[#F2D27A]">
              Bạn đang chạy đồng hồ cá nhân, nên thời gian trong phòng sẽ không được ghi nhận để tránh tính trùng. <Link href="/focus" className="font-semibold underline">Mở Pomodoro</Link>
            </p>
          )}
          {isMember && phase === "focus" && myFocusMs >= 60_000 && !personalBusy && (
            <p className="mt-3 text-sm text-muted-fg">Bạn đã học {formatDuration(myFocusMs / 1000)} trong vòng này. Phiên sẽ được ghi nhận khi hết giờ.</p>
          )}
          {isMember && (
            <div className="mt-6 w-full max-w-md">
              <Input
                value={statusText || savedText}
                maxLength={80}
                onChange={(e) => setStatusText(e.target.value)}
                onBlur={() => void roomHeartbeat(id, me.userId, myStatus, statusText)}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                placeholder="Bạn đang học gì? (vd: Chương 3 Giải tích)"
                className="text-center"
              />
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Mục tiêu chung" icon={<Target />} tone="#E2622B" subtitle="Tổng thời gian cả phòng hôm nay" />
            <div className="px-5 pb-5">
              {room.goalText && <p className="mb-3 text-[15px] font-semibold">{room.goalText}</p>}
              <div className="mb-1.5 flex justify-between text-sm">
                <span>{formatDuration(todayTotal)}</span>
                <span className="text-muted-fg">/ {formatDuration(room.goalMinutes * 60)}</span>
              </div>
              <Progress value={goalPct} color="#E2622B" />
              <p className="mt-1.5 text-xs text-muted-fg">{goalPct >= 1 ? "🎉 Cả phòng đã đạt mục tiêu hôm nay!" : `Còn ${formatDuration(Math.max(0, room.goalMinutes * 60 - todayTotal))} nữa`}</p>
            </div>
          </Card>
          <Card>
            <CardHeader title="Học cùng nhau" icon={<Users />} tone="#2B6CD8" subtitle="Thời gian tập trung trong phòng" />
            <div className="space-y-2 px-5 pb-5">
              {stats.length === 0 && <p className="text-sm text-muted-fg">Chưa có phiên nào được ghi nhận. Hoàn thành một vòng tập trung để bắt đầu thống kê.</p>}
              {[...stats]
                .sort((a, b) => b.totalSeconds - a.totalSeconds)
                .map((s) => (
                  <div key={s.userId} className="flex items-center gap-2.5 text-sm">
                    <UserAvatar card={cards.get(s.userId) ?? null} className="size-8 text-[11px]" />
                    <UserLink card={cards.get(s.userId) ?? null} className="min-w-0 flex-1 truncate font-semibold" />
                    <span className="text-right">
                      <span className="block font-bold">{formatDuration(s.totalSeconds)}</span>
                      <span className="block text-xs text-muted-fg">hôm nay {formatDuration(s.todaySeconds)}</span>
                    </span>
                  </div>
                ))}
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title={`Thành viên (${members.length})`} icon={<Users />} tone="#2F9E5B" subtitle={`${online.length} đang trong phòng`} />
        <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
          {[...online, ...offline].map((m) => {
            const card = cards.get(m.userId) ?? null;
            const on = isOnline(m, now);
            const st = on ? m.status : "away";
            return (
              <div key={m.userId} className={cn("flex items-center gap-3 rounded-xl border border-border p-3", !on && "opacity-55")}>
                <span className="relative">
                  <span className="block rounded-full p-[3px]" style={{ background: on ? STATUS_COLOR[st] : "transparent" }}>
                    <span className="block rounded-full bg-card p-[2px]">
                      <UserAvatar card={card} className="size-10" />
                    </span>
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate">
                    <UserLink card={card} className="truncate" />
                    {m.userId === room.ownerId && <Crown className="size-3.5 shrink-0 text-[#E0A100]" aria-label="Chủ phòng" />}
                  </p>
                  <p className="truncate text-xs font-semibold" style={{ color: on ? STATUS_COLOR[st] : undefined }}>
                    {on ? STATUS_LABEL[st] : "Không trong phòng"}
                  </p>
                  {m.statusText && on && <p className="truncate text-xs text-muted-fg">📖 {m.statusText}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {isOwner && settings && (
        <RoomSettings
          room={room}
          onClose={() => setSettings(false)}
          onSaved={(r) => setRoom(r)}
          onDelete={() => {
            setSettings(false);
            setConfirmDelete(true);
          }}
        />
      )}
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Xóa phòng học?"
        message="Phòng và danh sách thành viên sẽ bị xóa. Thời gian học đã ghi nhận của mọi người vẫn được giữ trong thống kê cá nhân."
        onConfirm={async () => {
          await deleteRoom(id).catch(() => {});
          router.push("/rooms");
        }}
      />
      <ReportDialog open={reporting} onClose={() => setReporting(false)} type="room" id={id} />
    </div>
  );
}

function RoomSettings({ room, onClose, onSaved, onDelete }: { room: Room; onClose: () => void; onSaved: (r: Room) => void; onDelete: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    name: room.name,
    description: room.description,
    isPublic: room.isPublic,
    focusMinutes: room.focusMinutes,
    breakMinutes: room.breakMinutes,
    goalText: room.goalText,
    goalMinutes: room.goalMinutes,
    anyoneControls: room.anyoneControls,
  });
  const num = (v: string, min: number, max: number) => Math.max(min, Math.min(max, Number(v) || min));
  return (
    <Dialog
      open
      onClose={onClose}
      title="Cài đặt phòng"
      footer={
        <>
          <Button variant="ghost" className="mr-auto text-danger" onClick={onDelete}>
            <Trash2 /> Xóa phòng
          </Button>
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          <Button
            disabled={f.name.trim().length < 2}
            onClick={async () => {
              try {
                await updateRoom(room.id, f);
                onSaved({ ...room, ...f });
                toast({ kind: "success", title: "Đã lưu cài đặt phòng" });
                onClose();
              } catch (e) {
                toast({ kind: "error", title: "Không lưu được", description: (e as Error).message });
              }
            }}
          >
            Lưu
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Tên phòng"><Input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Mô tả"><Textarea value={f.description} rows={2} maxLength={300} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phút tập trung"><Input type="number" min={5} max={180} value={f.focusMinutes} onChange={(e) => setF({ ...f, focusMinutes: num(e.target.value, 5, 180) })} /></Field>
          <Field label="Phút giải lao"><Input type="number" min={1} max={60} value={f.breakMinutes} onChange={(e) => setF({ ...f, breakMinutes: num(e.target.value, 1, 60) })} /></Field>
        </div>
        <div className="grid grid-cols-[1fr_140px] gap-3">
          <Field label="Mục tiêu chung"><Input value={f.goalText} maxLength={200} onChange={(e) => setF({ ...f, goalText: e.target.value })} /></Field>
          <Field label="Phút cả phòng/ngày"><Input type="number" min={0} value={f.goalMinutes} onChange={(e) => setF({ ...f, goalMinutes: num(e.target.value, 0, 100000) })} /></Field>
        </div>
        <Switch checked={f.isPublic} onChange={(v) => setF({ ...f, isPublic: v })} label="Phòng công khai" description="Tắt để chỉ người có mã mời mới vào được." />
        <Switch checked={f.anyoneControls} onChange={(v) => setF({ ...f, anyoneControls: v })} label="Mọi thành viên điều khiển đồng hồ" description="Tắt để chỉ chủ phòng được bắt đầu, tạm dừng, đặt lại." />
        <p className="text-xs text-muted-fg">Thay đổi số phút có hiệu lực từ vòng tiếp theo.</p>
      </div>
    </Dialog>
  );
}
