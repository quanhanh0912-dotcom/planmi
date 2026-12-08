"use client";

import { useState } from "react";
import { Coffee, Loader2, Timer, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Field, Input, Textarea } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { Switch } from "@/components/community/shared";
import { createRoom, type Room } from "@/lib/community";

export function PhasePill({ room, now }: { room: Room; now: number }) {
  const running = room.timerPhase !== "idle" && room.timerPausedMs === null && room.timerEndsAt && new Date(room.timerEndsAt).getTime() > now - 60_000;
  if (room.timerPhase === "focus" && running)
    return (
      <Badge className="bg-secondary px-2.5 py-1 text-xs text-secondary-fg">
        <Timer className="size-3.5" /> Đang tập trung
      </Badge>
    );
  if (room.timerPhase === "break" && running)
    return (
      <Badge color="#B88600" className="px-2.5 py-1 text-xs">
        <Coffee className="size-3.5" /> Giải lao
      </Badge>
    );
  return (
    <Badge variant="outline" className="px-2.5 py-1 text-xs">
      <VideoOff className="size-3.5" /> Đang nghỉ
    </Badge>
  );
}

export function CreateRoomDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const [f, setF] = useState({ name: "", description: "", isPublic: true, focusMinutes: 25, breakMinutes: 5, goalText: "", goalMinutes: 120 });
  const [busy, setBusy] = useState(false);
  const num = (v: string, min: number, max: number) => Math.max(min, Math.min(max, Number(v) || min));
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Tạo phòng học"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          <Button
            disabled={busy || f.name.trim().length < 2}
            onClick={async () => {
              setBusy(true);
              try {
                onCreated(await createRoom(f));
              } catch (e) {
                toast({ kind: "error", title: "Không tạo được phòng", description: (e as Error).message });
                setBusy(false);
              }
            }}
          >
            {busy && <Loader2 className="animate-spin" />} Tạo phòng
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Tên phòng"><Input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="VD: Ôn thi cuối kỳ cùng nhau" /></Field>
        <Field label="Mô tả"><Textarea value={f.description} rows={2} maxLength={300} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Học gì, nội quy phòng…" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phút tập trung"><Input type="number" min={5} max={180} value={f.focusMinutes} onChange={(e) => setF({ ...f, focusMinutes: num(e.target.value, 5, 180) })} /></Field>
          <Field label="Phút giải lao"><Input type="number" min={1} max={60} value={f.breakMinutes} onChange={(e) => setF({ ...f, breakMinutes: num(e.target.value, 1, 60) })} /></Field>
        </div>
        <div className="grid grid-cols-[1fr_140px] gap-3">
          <Field label="Mục tiêu chung"><Input value={f.goalText} maxLength={200} onChange={(e) => setF({ ...f, goalText: e.target.value })} placeholder="VD: Xong 3 chương Giải tích" /></Field>
          <Field label="Phút cả phòng/ngày"><Input type="number" min={0} value={f.goalMinutes} onChange={(e) => setF({ ...f, goalMinutes: num(e.target.value, 0, 100000) })} /></Field>
        </div>
        <Switch checked={f.isPublic} onChange={(v) => setF({ ...f, isPublic: v })} label="Phòng công khai" description="Ai cũng thấy và vào được. Tắt để chỉ người có mã mời mới vào." />
      </div>
    </Dialog>
  );
}
