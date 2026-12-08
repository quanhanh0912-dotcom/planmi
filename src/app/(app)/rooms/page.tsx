"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Globe, KeyRound, Lock, Plus, Search, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState, Input, PageHeader } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { CommunityGate, Spinner } from "@/components/community/shared";
import { CreateRoomDialog, PhasePill } from "@/components/rooms/room-ui";
import { joinRoomByCode, listRooms, type ProfileCard } from "@/lib/community";
import { cn } from "@/lib/utils";

export default function RoomsPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Phòng học chung" description="Học cùng nhau theo một đồng hồ Pomodoro chung. Không cần bật camera hay micro." />
      <CommunityGate feature="Phòng học chung">{(me) => <RoomsBody me={me} />}</CommunityGate>
    </div>
  );
}

type Item = Awaited<ReturnType<typeof listRooms>>[number];

function RoomsBody({ me }: { me: ProfileCard }) {
  const toast = useToast();
  const router = useRouter();
  const [items, setItems] = useState<Item[] | null>(null);
  const [now, setNow] = useState(0);
  const [q, setQ] = useState("");
  const [code, setCode] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      listRooms(me.userId)
        .then((r) => {
          if (!alive) return;
          setItems(r);
          setNow(Date.now());
        })
        .catch((e) => toast({ kind: "error", title: "Không tải được danh sách phòng", description: (e as Error).message }));
    void load();
    const t = setInterval(load, 20_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [me.userId, toast]);

  const filtered = (items ?? []).filter((i) => !q.trim() || `${i.room.name} ${i.room.description} ${i.room.goalText}`.toLowerCase().includes(q.trim().toLowerCase()));
  const mine = filtered.filter((i) => i.isMember);
  const others = filtered.filter((i) => !i.isMember);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-fg" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm phòng học…" className="pl-9" />
        </div>
        <div className="flex gap-2">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Mã mời" className="w-32" />
          <Button
            variant="outline"
            disabled={!code.trim()}
            onClick={async () => {
              try {
                router.push(`/rooms/${await joinRoomByCode(code)}`);
              } catch (e) {
                toast({ kind: "error", title: "Không vào được phòng", description: (e as Error).message });
              }
            }}
          >
            <KeyRound /> Vào phòng
          </Button>
          <Button onClick={() => setCreating(true)}>
            <Plus /> Tạo phòng
          </Button>
        </div>
      </div>

      {items === null ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Video />}
            title="Chưa có phòng học nào"
            description="Tạo phòng đầu tiên, đặt thời gian Pomodoro chung rồi mời bạn bè vào học cùng."
            action={<Button onClick={() => setCreating(true)}><Plus /> Tạo phòng học</Button>}
          />
        </Card>
      ) : (
        <>
          {mine.length > 0 && <RoomGrid title="Phòng của bạn" items={mine} now={now} />}
          {others.length > 0 && <RoomGrid title="Phòng công khai" items={others} now={now} />}
          {filtered.length === 0 && <p className="text-sm text-muted-fg">Không có phòng khớp “{q}”.</p>}
        </>
      )}
      <CreateRoomDialog open={creating} onClose={() => setCreating(false)} onCreated={(id) => router.push(`/rooms/${id}`)} />
    </div>
  );
}

function RoomGrid({ title, items, now }: { title: string; items: Item[]; now: number }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold tracking-wide text-muted-fg uppercase">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map(({ room, online, members }) => (
          <Link key={room.id} href={`/rooms/${room.id}`} className="group">
            <Card className="flex h-full flex-col p-4 transition-shadow group-hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <PhasePill room={room} now={now} />
                <span className="flex items-center gap-1 text-xs text-muted-fg">
                  {room.isPublic ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
                  {room.isPublic ? "Công khai" : "Riêng tư"}
                </span>
              </div>
              <p className="mt-3 text-lg leading-tight font-bold group-hover:underline">{room.name}</p>
              {room.description && <p className="mt-1 line-clamp-2 text-sm text-muted-fg">{room.description}</p>}
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-3 text-sm">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className={cn("size-2 rounded-full", online ? "bg-[#2F9E5B]" : "bg-border-strong")} />
                  {online} đang học
                </span>
                <span className="text-muted-fg">· {members}/{room.maxMembers} thành viên</span>
                <Badge variant="outline" className="ml-auto">{room.focusMinutes}/{room.breakMinutes} phút</Badge>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}

