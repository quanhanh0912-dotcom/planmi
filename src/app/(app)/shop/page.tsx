"use client";

import { useMemo, useState } from "react";
import { Check, Coins, History, Lock, ShoppingBag, Sparkles } from "lucide-react";
import { useStore } from "@/store/store";
import { Badge, Card, CardHeader, PageHeader, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { Plant } from "@/components/garden/plant";
import { Decor } from "@/components/garden/decor";
import { Avatar } from "@/components/layout/app-shell";
import { CATEGORY_LABEL, GARDEN_THEMES, SHOP_ITEMS, getItem, inSeason, type PrefKey, type ShopCategory, type ShopItem } from "@/lib/shop";
import { cn, fmt } from "@/lib/utils";

type Tab = "seeds" | "decor" | "theme" | "timer" | "site" | "avatar" | "history";
const TAB_CATS: Record<Exclude<Tab, "history">, ShopCategory[]> = {
  seeds: ["flower", "tree", "special"],
  decor: ["decor"],
  theme: ["theme"],
  timer: ["timer"],
  site: ["site"],
  avatar: ["avatar", "frame"],
};
const PREF_OF: Partial<Record<ShopCategory, PrefKey>> = { theme: "gardenTheme", timer: "timerSkin", site: "siteTheme", avatar: "avatar", frame: "avatarFrame" };
const DEFAULT_OF: Partial<Record<ShopCategory, { value: string; name: string; description: string }>> = {
  theme: { value: "spring", name: "Mùa xuân", description: "Chủ đề mặc định, trời trong và cỏ non." },
  timer: { value: "classic", name: "Cổ điển", description: "Vòng đồng hồ xanh Planmi." },
  site: { value: "classic", name: "Planmi", description: "Bảng màu xanh lá mặc định." },
  avatar: { value: "", name: "Chữ cái đầu", description: "Hiển thị ảnh hoặc chữ cái đầu tên bạn." },
  frame: { value: "", name: "Không khung", description: "Avatar không có viền." },
};

export function ThemeSwatch({ themeId, className }: { themeId: string; className?: string }) {
  const t = GARDEN_THEMES[themeId.replace(/^theme:/, "")] ?? GARDEN_THEMES.spring;
  return (
    <svg viewBox="0 0 100 60" className={cn("rounded-[12px]", className)} aria-hidden>
      <defs>
        <linearGradient id={`sky-${themeId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={t.sky[0]} />
          <stop offset="1" stopColor={t.sky[1]} />
        </linearGradient>
      </defs>
      <rect width="100" height="60" fill={`url(#sky-${themeId})`} />
      {t.stars && [12, 30, 52, 70, 88, 22, 62].map((x, i) => <circle key={i} cx={x} cy={6 + ((i * 7) % 18)} r="0.9" fill="#fff" />)}
      <circle cx="80" cy="14" r="7" fill={t.sun} opacity="0.95" />
      <path d="M0 42 Q25 34 50 40 T100 38 V60 H0Z" fill={t.ground[0]} />
      <path d="M0 50 Q30 44 60 50 T100 48 V60 H0Z" fill={t.ground[1]} />
      {t.snow && [10, 26, 44, 60, 76, 92, 18, 52, 84].map((x, i) => <circle key={i} cx={x} cy={8 + ((i * 11) % 30)} r="1" fill="#fff" />)}
    </svg>
  );
}

function ItemArt({ item }: { item: ShopItem }) {
  if (item.id.startsWith("seed:")) return <Plant species={item.id.slice(5)} stage={3} className="size-24" />;
  if (item.category === "decor") return <Decor kind={item.id} className="size-24" />;
  if (item.category === "theme") return <ThemeSwatch themeId={item.id} className="h-24 w-36" />;
  if (item.category === "timer")
    return (
      <svg viewBox="0 0 100 100" className="size-24 -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r="38" fill="none" stroke="var(--secondary)" strokeWidth="8" />
        <circle cx="50" cy="50" r="38" fill="none" stroke={item.value} strokeWidth="8" strokeLinecap="round" strokeDasharray="238.8" strokeDashoffset="70" />
      </svg>
    );
  if (item.category === "site")
    return (
      <div className="flex h-24 w-36 overflow-hidden rounded-[12px] ring-1 ring-border">
        <div className="w-10 bg-[#0F3B27] p-1.5">
          <div className="h-2 rounded" style={{ background: item.value }} />
          <div className="mt-1 h-1.5 rounded bg-white/30" />
          <div className="mt-1 h-1.5 rounded bg-white/30" />
        </div>
        <div className="flex-1 bg-[#F7F9F7] p-2">
          <div className="h-3 w-12 rounded" style={{ background: `color-mix(in srgb, ${item.value} 45%, white)` }} />
          <div className="mt-2 h-8 rounded bg-white ring-1 ring-black/5" />
        </div>
      </div>
    );
  if (item.category === "avatar") return <Avatar name="" emoji={item.value} className="size-20 text-5xl" />;
  if (item.category === "frame") return <Avatar name="Planmi" frame={item.value} className="size-20 text-xl" />;
  return null;
}

function DefaultArt({ cat }: { cat: ShopCategory }) {
  if (cat === "theme") return <ThemeSwatch themeId="spring" className="h-24 w-36" />;
  if (cat === "timer") return <ItemArt item={{ id: "timer:classic", name: "", category: "timer", price: 0, description: "", value: "#0F3B27" }} />;
  if (cat === "site") return <ItemArt item={{ id: "site:classic", name: "", category: "site", price: 0, description: "", value: "#92FF5F" }} />;
  return <Avatar name="Planmi" className="size-20 text-xl" />;
}

export default function ShopPage() {
  const { data, derived, buy, pref, setPref } = useStore();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("seeds");
  const [confirm, setConfirm] = useState<ShopItem | null>(null);

  const countOf = (id: string) => data.purchases.filter((p) => p.itemId === id).length;
  const equippedValue = (cat: ShopCategory) => (PREF_OF[cat] ? pref(PREF_OF[cat]!) : null);

  const equip = (cat: ShopCategory, value: string) => {
    const key = PREF_OF[cat];
    if (!key) return;
    setPref(key, value);
    toast({ kind: "success", title: "Đã áp dụng" });
  };

  const history = useMemo(() => [...data.purchases].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [data.purchases]);

  const renderCard = (item: ShopItem) => {
    const owned = derived.owned.has(item.id);
    const count = countOf(item.id);
    const available = inSeason(item);
    const equipped = equippedValue(item.category) === item.id;
    const canEquip = !!PREF_OF[item.category];
    const affordable = derived.balance >= item.price;
    return (
      <Card key={item.id} className={cn("flex flex-col p-4", equipped && "ring-2 ring-primary")}>
        <div className="relative flex h-32 items-center justify-center rounded-[14px] bg-gradient-to-b from-card-muted/40 to-card-muted">
          <ItemArt item={item} />
          {item.season && (
            <Badge color="#D6409F" className="absolute top-2 left-2">
              <Sparkles className="size-3" /> Giới hạn
            </Badge>
          )}
          {owned && (
            <Badge color="#1F8A4C" className="absolute top-2 right-2">
              <Check className="size-3" /> {item.stackable ? `Có ${count}` : "Đã có"}
            </Badge>
          )}
        </div>
        <p className="mt-3 font-bold">{item.name}</p>
        <p className="mt-0.5 flex-1 text-sm text-muted-fg">{item.description}</p>
        {item.season && <p className="mt-1 text-xs font-medium text-[#B02A82] dark:text-[#F48FCB]">{item.season.label}</p>}
        <div className="mt-3 flex gap-2">
          {owned && canEquip ? (
            <Button variant={equipped ? "secondary" : "outline"} size="sm" className="flex-1" disabled={equipped} onClick={() => equip(item.category, item.id)}>
              {equipped ? "Đang dùng" : "Sử dụng"}
            </Button>
          ) : null}
          {(!owned || item.stackable) && (
            <Button size="sm" className="flex-1" disabled={!available || !affordable} onClick={() => setConfirm(item)} title={!affordable ? `Cần thêm ${item.price - derived.balance} xu` : undefined}>
              {!available ? (
                <>
                  <Lock /> Hết mùa
                </>
              ) : (
                <>
                  <Coins /> {item.price} xu
                </>
              )}
            </Button>
          )}
        </div>
      </Card>
    );
  };

  const renderDefault = (cat: ShopCategory) => {
    const d = DEFAULT_OF[cat];
    if (!d) return null;
    const equipped = equippedValue(cat) === d.value;
    return (
      <Card key={`default-${cat}`} className={cn("flex flex-col p-4", equipped && "ring-2 ring-primary")}>
        <div className="flex h-32 items-center justify-center rounded-[14px] bg-gradient-to-b from-card-muted/40 to-card-muted">
          <DefaultArt cat={cat} />
        </div>
        <p className="mt-3 font-bold">{d.name}</p>
        <p className="mt-0.5 flex-1 text-sm text-muted-fg">{d.description}</p>
        <Button variant={equipped ? "secondary" : "outline"} size="sm" className="mt-3" disabled={equipped} onClick={() => equip(cat, d.value)}>
          {equipped ? "Đang dùng" : "Sử dụng"} · Miễn phí
        </Button>
      </Card>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Cửa hàng" description="Dùng xu tích lũy từ việc học để mở khóa hạt giống, trang trí khu vườn và cá nhân hóa Planmi." />

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#FFC700] via-[#FFD43B] to-[#FFE58A] p-6 text-[#0F3B27] shadow-pop">
          <div aria-hidden className="absolute -top-10 -right-6 size-48 rounded-full bg-white/40 blur-2xl" />
          <p className="relative text-sm font-semibold text-[#0F3B27]/75">Số dư hiện tại</p>
          <p className="tabular relative mt-1 flex items-center gap-2 text-5xl font-extrabold">
            <Coins className="size-10" /> {derived.balance}
          </p>
          <p className="relative mt-3 text-sm font-medium text-[#0F3B27]/80">
            Đã kiếm {derived.earned} xu · đã tiêu {derived.spent} xu
          </p>
          <div className="relative mt-4 flex flex-wrap gap-2 text-xs font-semibold">
            {[
              ["Tập trung", derived.coins.focus],
              ["Mục tiêu", derived.coins.goals],
              ["Streak", derived.coins.streak],
              ["Thành tựu", derived.achievementCoins],
              ...(derived.adjusted ? [["Quà từ Planmi", derived.adjusted]] : []),
            ].map(([l, v]) => (
              <span key={l} className="rounded-full bg-white/55 px-3 py-1">
                {l}: {v}
              </span>
            ))}
          </div>
        </div>
        <Card>
          <CardHeader title="Cách kiếm xu" icon={<Coins />} tone="#E0A100" />
          <ul className="space-y-1.5 px-5 pb-5 text-sm">
            {[
              ["Mỗi 10 phút tập trung (phiên từ 10 phút)", "1 xu"],
              ["Hoàn thành mục tiêu ngày", "5 xu"],
              ["Hoàn thành mục tiêu tuần", "20 xu"],
              ["Hoàn thành mục tiêu tháng", "50 xu"],
              ["Mỗi chuỗi 7 ngày học liên tiếp", "15 xu"],
              ["Mở khóa thành tựu", "10–200 xu"],
            ].map(([a, b]) => (
              <li key={a} className="flex justify-between gap-3">
                <span className="text-muted-fg">{a}</span>
                <span className="shrink-0 font-semibold">{b}</span>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        className="flex-wrap"
        options={[
          { value: "seeds", label: "Hạt giống" },
          { value: "decor", label: "Trang trí" },
          { value: "theme", label: "Chủ đề vườn" },
          { value: "timer", label: "Đồng hồ" },
          { value: "site", label: "Giao diện" },
          { value: "avatar", label: "Avatar & khung" },
          { value: "history", label: "Lịch sử", icon: <History /> },
        ]}
      />

      {tab === "history" ? (
        <Card>
          <CardHeader title="Lịch sử giao dịch" icon={<History />} tone="#2B6CD8" subtitle={`${history.length} giao dịch · đã tiêu ${derived.spent} xu`} />
          {history.length ? (
            <ul className="divide-y divide-border px-5 pb-3">
              {history.map((p) => {
                const it = getItem(p.itemId);
                return (
                  <li key={p.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="flex size-10 items-center justify-center overflow-hidden rounded-[10px] bg-card-muted [&_svg]:size-9">{it && <ItemArt item={it} />}</span>
                    <span className="flex-1">
                      <span className="block font-semibold">{it?.name ?? p.itemId}</span>
                      <span className="text-xs text-muted-fg">
                        {it ? CATEGORY_LABEL[it.category] : ""} · {fmt(p.createdAt, "HH:mm dd/MM/yyyy")}
                      </span>
                    </span>
                    <span className="tabular font-semibold text-[#C2410C] dark:text-[#FF9566]">−{p.price} xu</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-5 pb-6 text-sm text-muted-fg">Bạn chưa mua vật phẩm nào.</p>
          )}
        </Card>
      ) : (
        TAB_CATS[tab].map((cat) => {
          const items = SHOP_ITEMS.filter((i) => i.category === cat);
          return (
            <section key={cat}>
              <h2 className="mb-3 text-lg font-bold">{CATEGORY_LABEL[cat]}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {DEFAULT_OF[cat] && renderDefault(cat)}
                {items.map(renderCard)}
              </div>
            </section>
          );
        })
      )}
      {tab === "seeds" && <p className="text-sm text-muted-fg">Hạt giống đã mua sẽ xuất hiện trong phần chọn hạt giống của Pomodoro. Cây sồi, thông, xương rồng và hoa hồng phấn luôn miễn phí.</p>}

      <Dialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title="Xác nhận mua"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Hủy
            </Button>
            <Button
              onClick={() => {
                if (!confirm) return;
                const r = buy(confirm.id);
                if (r.ok) {
                  toast({ kind: "success", title: `Đã mua ${confirm.name}`, description: `−${confirm.price} xu` });
                  if (PREF_OF[confirm.category] && !confirm.stackable) setPref(PREF_OF[confirm.category]!, confirm.id);
                } else toast({ kind: "error", title: "Không thể mua", description: r.reason });
                setConfirm(null);
              }}
            >
              <ShoppingBag /> Mua với {confirm?.price} xu
            </Button>
          </>
        }
      >
        {confirm && (
          <div className="flex flex-col items-center text-center">
            <ItemArt item={confirm} />
            <p className="mt-3 text-lg font-bold">{confirm.name}</p>
            <p className="text-sm text-muted-fg">{confirm.description}</p>
            <p className="mt-3 text-sm">
              Số dư sau khi mua: <b>{derived.balance - confirm.price} xu</b>
            </p>
            {confirm.category === "decor" && <p className="mt-1 text-xs text-muted-fg">Sau khi mua, vào Khu vườn → Chỉnh sửa để đặt vật phẩm.</p>}
          </div>
        )}
      </Dialog>
    </div>
  );
}
