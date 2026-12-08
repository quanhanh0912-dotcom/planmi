"use client";

import { treeTier } from "@/lib/logic";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Lock, Move, Palette, Share2, Sprout, Trees } from "lucide-react";
import type { GoalLevel } from "@/lib/types";
import { useStore } from "@/store/store";
import { Card, CardHeader, PageHeader, Progress, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Plant, SPECIES, STAGE_LABEL } from "@/components/garden/plant";
import { Decor } from "@/components/garden/decor";
import { GardenScene, defaultSpot, exportScenePng, type SceneObject } from "@/components/garden/garden-scene";
import { FREE_SEEDS, GARDEN_THEMES, getItem, SHOP_ITEMS } from "@/lib/shop";
import { cn, nowISO, parseDay, periodEnd, periodLabel, periodShift, periodStartOf } from "@/lib/utils";

type View = "all" | "day" | "week" | "month" | "year";

export default function GardenPage() {
  const { data, today, derived, pref, setPref, upsert, remove } = useStore();
  const toast = useToast();
  const ws = data.profile.weekStartsOn;
  const [view, setView] = useState<View>("all");
  const [anchor, setAnchor] = useState(today);
  const [editing, setEditing] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const range = useMemo(() => {
    if (view === "all") return null;
    const from = periodStartOf(view as GoalLevel, parseDay(anchor), ws);
    return { from, to: periodEnd(view as GoalLevel, from) };
  }, [view, anchor, ws]);

  const allTrees = useMemo(() => data.focusSessions.filter((s) => s.plantedSpecies).sort((a, b) => a.endedAt.localeCompare(b.endedAt)), [data.focusSessions]);
  const trees = range ? allTrees.filter((s) => s.localDate >= range.from && s.localDate <= range.to) : allTrees;
  const spots = useMemo(() => new Map(data.gardenSpots.map((g) => [g.id, g])), [data.gardenSpots]);
  const decorOwned = data.purchases.filter((p) => p.itemId.startsWith("decor:"));
  const decorPlaced = decorOwned.filter((p) => spots.has(p.id));
  const decorUnplaced = decorOwned.filter((p) => !spots.has(p.id));

  const MAX = 300;
  const objects: SceneObject[] = (() => {
    const shownTrees = trees.slice(-MAX);
    const list: SceneObject[] = shownTrees.map((s, i) => {
      const sp = spots.get(s.id) ?? defaultSpot(s.id, i, shownTrees.length);
      return { id: s.id, kind: "tree", ref: s.plantedSpecies!, x: sp.x, y: sp.y, tier: treeTier(s.focusSeconds) };
    });
    for (const p of decorPlaced) {
      const sp = spots.get(p.id)!;
      list.push({ id: p.id, kind: "decor", ref: p.itemId, x: sp.x, y: sp.y });
    }
    return list;
  })();

  const themeId = pref("gardenTheme");
  const ownedThemes = ["spring", ...data.purchases.filter((p) => p.itemId.startsWith("theme:")).map((p) => p.itemId)];

  const speciesCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of allTrees) m.set(s.plantedSpecies!, (m.get(s.plantedSpecies!) ?? 0) + 1);
    return m;
  }, [allTrees]);
  const ownedSeeds = new Set([...FREE_SEEDS, ...data.purchases.filter((p) => p.itemId.startsWith("seed:")).map((p) => p.itemId.slice(5))]);

  const milestones = [10, 25, 50, 100, 200, 500, 1000];
  const nextMilestone = milestones.find((m) => m > derived.treeCount) ?? derived.treeCount;
  const prevMilestone = [...milestones].reverse().find((m) => m <= derived.treeCount) ?? 0;

  const label =
    view === "all"
      ? "Toàn bộ khu vườn"
      : view === "day" && anchor === today
        ? "Hôm nay"
        : periodLabel(view as GoalLevel, range!.from);

  const download = async (share: boolean) => {
    if (!svgRef.current) return;
    try {
      const blob = await exportScenePng(svgRef.current);
      const file = new File([blob], `khu-vuon-planmi-${today}.png`, { type: "image/png" });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Khu vườn Planmi của mình", text: `Mình đã trồng ${derived.treeCount} cây cùng Planmi 🌱` });
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
      toast({ kind: "success", title: share ? "Đã tải ảnh khu vườn để bạn chia sẻ" : "Đã tải ảnh khu vườn" });
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast({ kind: "error", title: "Không tạo được ảnh", description: (e as Error).message });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Khu vườn"
        description="Mỗi phiên tập trung trọn vẹn từ 5 phút là một cây mới. Phiên càng dài, cây càng lớn: 5–25 phút mầm cây, 30–55 phút cây con, 60–85 phút cây lớn, 90–120 phút cây to."
        actions={
          <>
            <Button variant={editing ? "primary" : "outline"} onClick={() => setEditing((v) => !v)}>
              <Move /> {editing ? "Xong" : "Sắp xếp & trang trí"}
            </Button>
            <Button variant="outline" onClick={() => download(true)}>
              <Share2 /> Chia sẻ ảnh
            </Button>
            <Button variant="ghost" size="icon" aria-label="Tải ảnh khu vườn" title="Tải ảnh khu vườn" onClick={() => download(false)}>
              <Download />
            </Button>
          </>
        }
      />

      <Card className="flex flex-col gap-3 p-3 md:flex-row md:items-center md:justify-between">
        <Segmented<View>
          value={view}
          onChange={(v) => {
            setView(v);
            setAnchor(today);
          }}
          options={[
            { value: "all", label: "Tất cả" },
            { value: "day", label: "Ngày" },
            { value: "week", label: "Tuần" },
            { value: "month", label: "Tháng" },
            { value: "year", label: "Năm" },
          ]}
        />
        <div className="flex items-center gap-1">
          {view !== "all" && (
            <Button variant="ghost" size="icon-sm" aria-label="Kỳ trước" onClick={() => setAnchor(periodShift(view as GoalLevel, range!.from, -1))}>
              <ChevronLeft />
            </Button>
          )}
          <span className="min-w-44 text-center font-bold">{label}</span>
          {view !== "all" && (
            <Button variant="ghost" size="icon-sm" aria-label="Kỳ sau" disabled={range!.to >= today} onClick={() => setAnchor(periodShift(view as GoalLevel, range!.from, 1))}>
              <ChevronRight />
            </Button>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="relative">
          <GardenScene
            ref={svgRef}
            themeId={themeId}
            objects={objects}
            editable={editing}
            className={cn("block h-auto w-full select-none", editing && "cursor-crosshair")}
            title={`Khu vườn có ${trees.length} cây`}
            onMove={(id, x, y) => upsert("gardenSpots", { id, x, y, updatedAt: nowISO() })}
          />
          <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2">
            <span className="rounded-full bg-white/80 px-3 py-1 text-sm font-bold text-[#0F3B27] shadow-soft backdrop-blur">
              🌳 {trees.length} cây{view !== "all" ? " trong kỳ" : ""}
            </span>
            {trees.length > MAX && <span className="rounded-full bg-white/80 px-3 py-1 text-xs text-[#0F3B27] backdrop-blur">Hiển thị {MAX} cây gần nhất</span>}
          </div>
          {trees.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="rounded-[16px] bg-white/85 px-5 py-4 text-center text-[#0F3B27] shadow-pop backdrop-blur">
                <p className="font-bold">{view === "all" ? "Khu vườn đang chờ hạt giống đầu tiên" : "Chưa có cây nào trong kỳ này"}</p>
                <Link href="/focus" className="mt-1 inline-block text-sm font-semibold underline">
                  Bắt đầu một phiên tập trung →
                </Link>
              </div>
            </div>
          )}
        </div>
        {editing && (
          <div className="border-t border-border p-4">
            <p className="text-sm text-muted-fg">Kéo cây hoặc vật trang trí để đổi vị trí. Vị trí được lưu tự động.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm font-bold">Vật trang trí chưa đặt:</span>
              {decorUnplaced.length === 0 && (
                <span className="text-sm text-muted-fg">
                  Không có.{" "}
                  <Link href="/shop" className="font-semibold text-primary-strong underline dark:text-accent">
                    Mua thêm ở Cửa hàng
                  </Link>
                </span>
              )}
              {decorUnplaced.map((p, i) => (
                <button
                  key={p.id}
                  onClick={() => upsert("gardenSpots", { id: p.id, x: 20 + ((i * 13) % 60), y: 70, updatedAt: nowISO() })}
                  className="flex items-center gap-1.5 rounded-full border border-border py-1 pr-3 pl-1 text-sm hover:bg-card-muted"
                >
                  <Decor kind={p.itemId} className="size-7" /> {getItem(p.itemId)?.name} · Đặt vào vườn
                </button>
              ))}
            </div>
            {decorPlaced.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="mr-1 text-sm font-bold">Đã đặt:</span>
                {decorPlaced.map((p) => (
                  <button key={p.id} onClick={() => remove("gardenSpots", p.id)} className="flex items-center gap-1.5 rounded-full border border-border py-1 pr-3 pl-1 text-sm hover:bg-card-muted" title="Cất vào kho">
                    <Decor kind={p.itemId} className="size-7" /> {getItem(p.itemId)?.name} · Cất đi
                  </button>
                ))}
              </div>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="mt-3"
              onClick={() => {
                trees.forEach((s) => spots.has(s.id) && remove("gardenSpots", s.id));
                toast({ kind: "success", title: "Đã xếp lại cây theo vị trí mặc định" });
              }}
            >
              Xếp lại cây tự động
            </Button>
          </div>
        )}
      </Card>

      <section className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader title="Tiến trình phát triển" icon={<Trees />} tone="#2F9E5B" subtitle={`${derived.treeCount} cây đã trồng`} />
          <div className="px-5 pb-5">
            <div className="flex items-end justify-between">
              <p className="tabular text-4xl font-extrabold">{derived.treeCount}</p>
              <p className="text-sm text-muted-fg">Mốc tiếp theo: {nextMilestone} cây</p>
            </div>
            <Progress value={nextMilestone === prevMilestone ? 1 : (derived.treeCount - prevMilestone) / (nextMilestone - prevMilestone)} className="mt-2" />
            <p className="mt-4 mb-2 text-sm font-bold">Các giai đoạn của cây</p>
            <div className="grid grid-cols-4 gap-1 text-center">
              {[0, 1, 2, 3].map((st) => (
                <div key={st}>
                  <Plant species="oak" stage={st as 0 | 1 | 2 | 3} className="mx-auto size-14" />
                  <p className="text-xs text-muted-fg">{STAGE_LABEL[st]}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-fg">Cây lớn dần theo tiến độ phiên học và trưởng thành khi bạn hoàn thành phiên.</p>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Bộ sưu tập cây" icon={<Sprout />} tone="#1F9C96" subtitle={`${[...speciesCount.keys()].length}/${SPECIES.length} loại đã trồng · ${ownedSeeds.size} loại hạt giống đang có`} />
          <div className="grid grid-cols-2 gap-2.5 px-5 pb-5 sm:grid-cols-3 md:grid-cols-4">
            {SPECIES.map((sp) => {
              const n = speciesCount.get(sp.id) ?? 0;
              const owned = ownedSeeds.has(sp.id);
              const item = SHOP_ITEMS.find((i) => i.id === `seed:${sp.id}`);
              return (
                <div key={sp.id} className={cn("relative rounded-[14px] border border-border p-3 text-center", !owned && "bg-card-muted/50")}>
                  <Plant species={sp.id} stage={3} className={cn("mx-auto size-16", !owned && "opacity-40 grayscale")} />
                  <p className="mt-1 text-sm font-semibold">{sp.name}</p>
                  {owned ? (
                    <p className="text-xs text-muted-fg">{n ? `Đã trồng ${n} cây` : "Chưa trồng"}</p>
                  ) : (
                    <Link href="/shop" className="inline-flex items-center gap-1 text-xs font-semibold text-primary-strong hover:underline dark:text-accent">
                      <Lock className="size-3" /> {item?.price} xu
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </section>

      <Card>
        <CardHeader title="Chủ đề khu vườn" icon={<Palette />} tone="#9B59D0" subtitle="Đổi bối cảnh cho khu vườn của bạn" />
        <div className="flex flex-wrap gap-3 px-5 pb-5">
          {Object.entries(GARDEN_THEMES).map(([key, t]) => {
            const id = key === "spring" ? "spring" : `theme:${key}`;
            const owned = ownedThemes.includes(id);
            const active = themeId === id;
            return (
              <button
                key={key}
                onClick={() => (owned ? setPref("gardenTheme", id) : undefined)}
                disabled={!owned}
                className={cn("w-40 overflow-hidden rounded-[14px] border text-left transition", active ? "border-primary ring-2 ring-primary" : "border-border hover:shadow-pop", !owned && "cursor-not-allowed opacity-60")}
              >
                <div className="h-16" style={{ background: `linear-gradient(${t.sky[0]}, ${t.sky[1]} 60%, ${t.ground[0]} 60%)` }} />
                <div className="flex items-center justify-between px-3 py-2 text-sm">
                  <span className="font-semibold">{t.name}</span>
                  {active ? <span className="text-xs text-primary-strong dark:text-accent">Đang dùng</span> : !owned ? <Lock className="size-3.5 text-muted-fg" /> : null}
                </div>
              </button>
            );
          })}
        </div>
        {ownedThemes.length < Object.keys(GARDEN_THEMES).length && (
          <p className="px-5 pb-5 text-sm text-muted-fg">
            Mở khóa thêm chủ đề trong{" "}
            <Link href="/shop" className="font-semibold text-primary-strong underline dark:text-accent">
              Cửa hàng
            </Link>
            .
          </p>
        )}
      </Card>
    </div>
  );
}
