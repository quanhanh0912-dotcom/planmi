"use client";

import { useEffect, useMemo } from "react";
import { Clock, Coins, Headphones, History, Sprout } from "lucide-react";
import { useStore } from "@/store/store";
import { useFocus } from "@/components/focus/focus-provider";
import { AmbientPanel, FocusTimer, MODE_LABEL } from "@/components/focus/focus-timer";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Plant, getSpecies } from "@/components/garden/plant";
import { fmt, formatMinutes } from "@/lib/utils";

export default function FocusPage() {
  const { data, today } = useStore();
  const f = useFocus();

  // Chọn sẵn nhiệm vụ khi đi từ trang Nhiệm vụ (?task=…)
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("task");
    if (id && f.state.status === "idle" && data.tasks.some((t) => t.id === id)) f.configure({ taskId: id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const todaySessions = useMemo(() => data.focusSessions.filter((s) => s.localDate === today), [data.focusSessions, today]);
  const recent = useMemo(() => [...data.focusSessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt)).slice(0, 15), [data.focusSessions]);
  const todayMin = todaySessions.reduce((a, s) => a + s.focusSeconds, 0) / 60;
  const goal = data.profile.dailyGoalMinutes;
  const taskName = (id: string | null) => data.tasks.find((t) => t.id === id)?.title;
  const r = f.lastResult;

  return (
    <div>
      <PageHeader title="Tập trung" description="Mỗi phiên học trọn vẹn sẽ trồng thêm một cây trong khu vườn của bạn." />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card className="flex flex-col items-center px-4 py-8 sm:px-8">
          <FocusTimer />
        </Card>
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader title="Hôm nay" icon={<Clock />} />
            <div className="grid grid-cols-3 gap-2 px-5 pb-5 text-center">
              <div className="rounded-xl bg-card-muted p-3">
                <p className="tabular text-xl font-semibold">{Math.round(todayMin)}</p>
                <p className="text-[11px] text-muted-fg">phút / {goal}</p>
              </div>
              <div className="rounded-xl bg-card-muted p-3">
                <p className="tabular text-xl font-semibold">{todaySessions.filter((s) => s.completed).length}</p>
                <p className="text-[11px] text-muted-fg">phiên trọn vẹn</p>
              </div>
              <div className="rounded-xl bg-card-muted p-3">
                <p className="tabular text-xl font-semibold">{todaySessions.filter((s) => s.plantedSpecies).length}</p>
                <p className="text-[11px] text-muted-fg">cây đã trồng</p>
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Âm thanh tập trung" icon={<Headphones />} />
            <div className="px-5 pb-5">
              <AmbientPanel />
            </div>
          </Card>
          <Card>
            <CardHeader title="Lịch sử phiên học" icon={<History />} />
            {recent.length === 0 ? (
              <EmptyState icon={<Sprout />} title="Chưa có phiên nào" description="Bắt đầu phiên đầu tiên để gieo hạt giống nhé!" className="py-6" />
            ) : (
              <ul className="max-h-96 divide-y divide-border overflow-y-auto px-5 pb-3">
                {recent.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 py-2.5">
                    <Plant species={s.seed} stage={s.plantedSpecies ? 3 : 1} withered={!s.plantedSpecies} ground={false} className="size-9 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{taskName(s.taskId) || s.subject || MODE_LABEL[s.mode]}</p>
                      <p className="text-xs text-muted-fg">
                        {fmt(s.endedAt, "HH:mm · dd/MM")} · {formatMinutes(s.focusSeconds / 60)}
                        {!s.completed && " · kết thúc sớm"}
                      </p>
                    </div>
                    {s.coinsEarned > 0 && (
                      <span className="flex items-center gap-1 text-xs font-medium text-[#B08530]">
                        <Coins className="size-3.5" />+{s.coinsEarned}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Dialog open={!!r && !!r.plantedSpecies} onClose={f.clearResult} title="Hoàn thành phiên tập trung 🎉" size="sm" footer={<Button onClick={f.clearResult}>Tuyệt vời!</Button>}>
        {r && (
          <div className="flex flex-col items-center text-center">
            <Plant species={r.seed} stage={3} className="size-36" />
            <p className="mt-2 font-semibold">Bạn đã trồng thêm một {getSpecies(r.seed).name.toLowerCase()}!</p>
            <p className="mt-1 text-sm text-muted-fg">
              {formatMinutes(r.focusSeconds / 60)} tập trung · +{r.coinsEarned} xu
            </p>
          </div>
        )}
      </Dialog>
    </div>
  );
}
