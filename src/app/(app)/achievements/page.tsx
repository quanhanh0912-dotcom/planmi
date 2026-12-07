"use client";

import { useState } from "react";
import { Coins, Lock, Trophy } from "lucide-react";
import { useStore } from "@/store/store";
import { Card, PageHeader, Progress, Segmented } from "@/components/ui/primitives";
import { TONE_COLOR, type AchievementState } from "@/lib/achievements";
import { cn } from "@/lib/utils";

function Medal({ a }: { a: AchievementState }) {
  const color = TONE_COLOR[a.tone];
  return (
    <div className="relative size-20 shrink-0">
      <svg viewBox="0 0 80 80" className="absolute inset-0" aria-hidden>
        <path d="M26 4 L34 26 L22 30Z M54 4 L46 26 L58 30Z" fill={a.unlocked ? color : "var(--border-strong)"} opacity="0.55" />
        <circle cx="40" cy="44" r="30" fill={a.unlocked ? `color-mix(in srgb, ${color} 22%, var(--card))` : "var(--card-muted)"} stroke={a.unlocked ? color : "var(--border-strong)"} strokeWidth="3" />
        <circle cx="40" cy="44" r="23" fill="none" stroke={a.unlocked ? color : "var(--border)"} strokeWidth="1.5" strokeDasharray="3 3" />
      </svg>
      <span className={cn("absolute inset-x-0 top-[26px] text-center text-3xl leading-none", !a.unlocked && "opacity-35 grayscale")}>{a.icon}</span>
      {!a.unlocked && (
        <span className="absolute right-0 bottom-0 flex size-6 items-center justify-center rounded-full bg-card shadow-soft ring-1 ring-border">
          <Lock className="size-3.5 text-muted-fg" />
        </span>
      )}
    </div>
  );
}

export default function AchievementsPage() {
  const { derived } = useStore();
  const [filter, setFilter] = useState<"all" | "unlocked" | "locked">("all");
  const list = derived.achievements.filter((a) => (filter === "all" ? true : filter === "unlocked" ? a.unlocked : !a.unlocked));
  const unlocked = derived.achievements.filter((a) => a.unlocked);
  const pct = unlocked.length / derived.achievements.length;
  const next = derived.achievements.filter((a) => !a.unlocked).sort((a, b) => b.progress / b.target - a.progress / a.target)[0];

  return (
    <div className="space-y-5">
      <PageHeader title="Thành tựu" description="Mỗi huy hiệu là một cột mốc trên hành trình học tập của bạn. Mở khóa để nhận thêm xu." />

      <section className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="flex items-center gap-5 p-5">
          <span className="flex size-16 items-center justify-center rounded-[18px] bg-[#FFC700]/25 text-[#B07D00] dark:text-[#FFC700]">
            <Trophy className="size-8" />
          </span>
          <div className="flex-1">
            <p className="tabular text-3xl font-extrabold">
              {unlocked.length}/{derived.achievements.length}
            </p>
            <p className="text-sm text-muted-fg">thành tựu đã mở khóa · {derived.achievementCoins} xu thưởng</p>
            <Progress value={pct} color="#E0A100" className="mt-2" />
          </div>
        </Card>
        {next && (
          <Card className="flex items-center gap-4 p-5">
            <Medal a={next} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold tracking-wide text-muted-fg uppercase">Sắp đạt được</p>
              <p className="text-lg font-bold">{next.name}</p>
              <p className="text-sm text-muted-fg">{next.description}</p>
              <Progress value={next.progress / next.target} color={TONE_COLOR[next.tone]} className="mt-2" />
              <p className="mt-1 text-xs text-muted-fg">
                {next.progress}/{next.target} {next.unit}
              </p>
            </div>
          </Card>
        )}
      </section>

      <Segmented
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: `Tất cả (${derived.achievements.length})` },
          { value: "unlocked", label: `Đã mở khóa (${unlocked.length})` },
          { value: "locked", label: `Chưa mở khóa (${derived.achievements.length - unlocked.length})` },
        ]}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((a) => (
          <Card key={a.id} className={cn("flex gap-4 p-4", a.unlocked && "ring-1")} style={a.unlocked ? { ["--tw-ring-color" as string]: `color-mix(in srgb, ${TONE_COLOR[a.tone]} 45%, transparent)` } : undefined}>
            <Medal a={a} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="font-bold">{a.name}</p>
                <span className={cn("flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold", a.unlocked ? "bg-[#FFC700]/25 text-[#8A6200] dark:text-[#FFC700]" : "bg-card-muted text-muted-fg")}>
                  <Coins className="size-3.5" />+{a.reward}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-muted-fg">{a.description}</p>
              <Progress value={a.progress / a.target} color={a.unlocked ? TONE_COLOR[a.tone] : undefined} className="mt-2.5 h-1.5" />
              <p className="mt-1 text-xs text-muted-fg">{a.unlocked ? "Đã mở khóa 🎉" : `${a.progress}/${a.target} ${a.unit}`}</p>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
