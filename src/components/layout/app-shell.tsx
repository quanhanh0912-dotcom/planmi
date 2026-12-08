"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bell,
  ChevronsLeft,
  ChevronsRight,
  Coins,
  Flame,
  LogIn,
  UserRound,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { cn, fmt, formatClock, LEVEL_LABEL } from "@/lib/utils";
import { useStore } from "@/store/store";
import { getItem } from "@/lib/shop";
import { useFocus } from "@/components/focus/focus-provider";
import { Logo } from "./logo";
import { MOBILE_NAV, NAV, type NavItem } from "./nav";
import { useQuickCreate } from "./quick-create";
import { useReminderScheduler, useUpcoming } from "./reminders";
import { MenuItem, Popover } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useIsAdmin } from "@/lib/admin";
import { AdminSideEffects } from "@/components/admin/side-effects";

const COLLAPSE_KEY = "planmi:sidebar-collapsed";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, url, className, emoji, frame }: { name: string; url?: string | null; className?: string; emoji?: string; frame?: string }) {
  const inner = emoji ? (
    <span className={cn("flex size-9 items-center justify-center rounded-full bg-secondary text-xl leading-none", className)}>{emoji}</span>
  ) : url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={cn("size-9 rounded-full object-cover", className)} referrerPolicy="no-referrer" />
  ) : (
    <span className={cn("flex size-9 items-center justify-center rounded-full bg-brand-yellow text-xs font-bold text-[#0F3B27]", className)}>{initials(name)}</span>
  );
  if (!frame) return inner;
  return (
    <span
      className="inline-flex rounded-full p-[2.5px]"
      style={{ background: frame === "rainbow" ? "conic-gradient(#FF7036, #FFC700, #92FF5F, #1F9C96, #2B6CD8, #9B59D0, #D6409F, #FF7036)" : frame }}
    >
      <span className="inline-flex rounded-full bg-card p-[1.5px]">{inner}</span>
    </span>
  );
}

function NavLink({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex items-center gap-2.5 rounded-[10px] px-3 py-[7px] text-[13.5px] font-semibold transition-colors",
        active ? "bg-sidebar-active text-sidebar-active-fg" : "text-sidebar-fg hover:bg-sidebar-hover",
        collapsed && "justify-center px-0 py-2.5",
      )}
    >
      <Icon className={cn("size-[18px] shrink-0", active ? "text-sidebar-active-fg" : "text-sidebar-muted group-hover:text-sidebar-fg")} />
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
    </Link>
  );
}

const ADMIN_ITEM: NavItem = { href: "/admin", label: "Quản trị", icon: ShieldCheck, phase: 1 };

function SidebarContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { user, mode } = useStore();
  const isAdmin = useIsAdmin(mode === "account" ? user?.id : null);
  return (
    <nav className="sidebar-scroll flex-1 space-y-5 overflow-y-auto px-3 pt-2 pb-6">
      {NAV.map((g) => (
        <div key={g.label}>
          {!collapsed ? (
            <p className="mb-1 px-3 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase">{g.label}</p>
          ) : (
            <div className="mx-auto mb-2 h-px w-6 bg-sidebar-border" />
          )}
          <div className="space-y-px">
            {g.items.map((it) => (
              <NavLink key={it.href} item={it} collapsed={collapsed} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      ))}
      {isAdmin && (
        <div>
          {!collapsed ? (
            <p className="mb-1 px-3 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase">Admin</p>
          ) : (
            <div className="mx-auto mb-2 h-px w-6 bg-sidebar-border" />
          )}
          <NavLink item={ADMIN_ITEM} collapsed={collapsed} onNavigate={onNavigate} />
        </div>
      )}
    </nav>
  );
}

function GlobalSearch() {
  const { data } = useStore();
  const { openTask, openGoal, openEvent } = useQuickCreate();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const match = (...xs: (string | undefined)[]) => xs.some((x) => x?.toLowerCase().includes(s));
    return [
      ...data.tasks.filter((t) => match(t.title, t.notes, t.labels.join(" "))).slice(0, 6).map((t) => ({ kind: "Nhiệm vụ", id: t.id, title: t.title, go: () => openTask({ task: t }) })),
      ...data.goals.filter((g) => match(g.title, g.description)).slice(0, 4).map((g) => ({ kind: `Mục tiêu ${LEVEL_LABEL[g.level].toLowerCase()}`, id: g.id, title: g.title, go: () => openGoal({ goal: g }) })),
      ...data.events.filter((e) => match(e.title, e.notes)).slice(0, 4).map((e) => ({ kind: "Sự kiện", id: e.id, title: e.title, go: () => openEvent({ event: e }) })),
      ...data.notes.filter((n) => match(n.title, n.plainText, n.labels.join(" "), n.folder)).slice(0, 5).map((n) => ({ kind: "Ghi chú", id: n.id, title: n.title || n.plainText.slice(0, 60) || "Ghi chú chưa đặt tên", go: () => router.push(`/notes?id=${n.id}`) })),
      ...data.library.filter((d) => match(d.title, d.fileName, d.notes, d.labels.join(" "), d.folder)).slice(0, 5).map((d) => ({ kind: "Tài liệu", id: d.id, title: d.title, go: () => router.push(`/library?id=${d.id}`) })),
      ...data.habits.filter((h) => !h.archived && match(h.title, h.description)).slice(0, 3).map((h) => ({ kind: "Thói quen", id: h.id, title: `${h.icon} ${h.title}`, go: () => router.push("/habits") })),
    ];
  }, [q, data, openTask, openGoal, openEvent, router]);

  return (
    <Popover
      open={open && q.trim().length > 0}
      onOpenChange={setOpen}
      align="start"
      className="w-full min-w-80"
      trigger={() => (
        <label className="relative flex h-10 w-full items-center">
          <Search className="pointer-events-none absolute right-4 size-4 text-muted-fg" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder="Tìm kiếm"
            className="h-10 w-full rounded-full border border-border-strong bg-card pr-10 pl-5 text-sm text-fg placeholder:text-muted-fg focus:border-primary focus:outline-none"
            aria-label="Tìm kiếm"
          />
        </label>
      )}
    >
      {(close) =>
        results.length ? (
          <div className="max-h-80 overflow-y-auto">
            {results.map((r) => (
              <button
                key={r.kind + r.id}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-card-muted"
                onClick={() => {
                  r.go();
                  close();
                  setQ("");
                }}
              >
                <span className="truncate">{r.title}</span>
                <span className="shrink-0 text-xs text-muted-fg">{r.kind}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="px-3 py-4 text-center text-sm text-muted-fg">Không tìm thấy kết quả</p>
        )
      }
    </Popover>
  );
}

function RunningTimerChip() {
  const { state, remaining, elapsed } = useFocus();
  const pathname = usePathname();
  if (state.status === "idle" || pathname.startsWith("/focus")) return null;
  const shown = remaining ?? elapsed;
  return (
    <Link
      href="/focus"
      className={cn(
        "tabular hidden items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold sm:flex",
        state.phase === "focus" ? "bg-secondary text-secondary-fg" : "bg-info-soft text-fg",
      )}
    >
      <span className={cn("size-2 rounded-full", state.status === "running" ? "animate-pulse bg-primary" : "bg-muted-fg")} />
      {formatClock(shown / 1000)}
    </Link>
  );
}

function Header({ onMenu }: { onMenu: () => void }) {
  const { derived, data, updateProfile, user, mode, signOut, displayName, pref } = useStore();
  const isAdmin = useIsAdmin(mode === "account" ? user?.id : null);
  const upcoming = useUpcoming();
  const router = useRouter();
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const [, force] = useState(0);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card/95 px-4 backdrop-blur md:px-8">
      <Button variant="ghost" size="icon" className="md:hidden" onClick={onMenu} aria-label="Mở menu">
        <Menu />
      </Button>
      <Link href="/" className="md:hidden">
        <Logo collapsed />
      </Link>
      <div className="hidden max-w-md flex-1 md:block">
        <GlobalSearch />
      </div>
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <RunningTimerChip />
        <div className="flex items-center gap-1 rounded-full bg-card px-2.5 py-1.5 text-sm font-semibold shadow-soft ring-1 ring-border" title="Chuỗi ngày học liên tiếp">
          <Flame className={cn("size-4", derived.streak.activeToday ? "text-[#FF7036]" : "text-muted-fg")} />
          <span className="tabular">{derived.streak.current}</span>
        </div>
        <Link href="/shop" className="flex items-center gap-1 rounded-full bg-card px-2.5 py-1.5 text-sm font-semibold shadow-soft ring-1 ring-border transition hover:ring-border-strong" title="Số xu hiện có · mở Cửa hàng">
          <Coins className="size-4 text-[#C99A3B]" />
          <span className="tabular">{derived.balance}</span>
        </Link>

        <Popover
          className="w-80"
          trigger={({ toggle }) => (
            <Button variant="ghost" size="icon" onClick={toggle} aria-label="Thông báo" className="relative">
              <Bell />
              {upcoming.length > 0 && <span className="absolute top-2 right-2 size-2 rounded-full bg-danger" />}
            </Button>
          )}
        >
          {(close) => (
            <div>
              <p className="px-2.5 pt-1.5 pb-2 text-sm font-semibold">Nhắc nhở & sắp tới</p>
              {upcoming.length === 0 ? (
                <p className="px-2.5 pb-3 text-sm text-muted-fg">Không có gì trong 24 giờ tới. Thảnh thơi! 🌿</p>
              ) : (
                <div className="max-h-80 overflow-y-auto">
                  {upcoming.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => {
                        close();
                        router.push(u.kind === "event" ? "/calendar" : "/tasks");
                      }}
                      className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-card-muted"
                    >
                      <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: u.color }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{u.title}</span>
                        <span className={cn("text-xs", u.overdue ? "text-danger" : "text-muted-fg")}>
                          {u.overdue ? "Quá hạn" : u.kind === "task" && u.id.endsWith(":due") ? "Đến hạn hôm nay" : fmt(u.at, "HH:mm · EEEE dd/MM")}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </Popover>

        {mode === "account" && user && (
          <Popover
            trigger={({ toggle }) => (
              <button onClick={toggle} aria-label="Tài khoản của bạn" className="relative rounded-full ring-offset-2 ring-offset-card hover:ring-2 hover:ring-border">
                <Avatar
                  name={displayName}
                  url={user.avatarUrl}
                  emoji={user.photoUploaded ? undefined : getItem(pref("avatar"))?.value}
                  frame={getItem(pref("avatarFrame"))?.value}
                />
                <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-[#2F9E5B] ring-2 ring-card" />
              </button>
            )}
          >
            {(close) => (
              <>
                <div className="flex items-center gap-3 px-2.5 py-2">
                  <Avatar name={displayName} url={user.avatarUrl} emoji={user.photoUploaded ? undefined : getItem(pref("avatar"))?.value} className="size-11 text-base" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{displayName}</p>
                    <p className="truncate text-xs text-muted-fg">{user.email}</p>
                  </div>
                </div>
                <div className="my-1 h-px bg-border" />
                <MenuItem icon={<UserRound />} onClick={() => (close(), router.push("/profile"))}>Hồ sơ cá nhân</MenuItem>
                <MenuItem
                  icon={dark ? <Sun /> : <Moon />}
                  onClick={() => {
                    updateProfile({ theme: dark ? "light" : "dark" });
                    force((x) => x + 1);
                  }}
                >
                  {dark ? "Giao diện sáng" : "Giao diện tối"}
                </MenuItem>
                <MenuItem icon={<Settings />} onClick={() => (close(), router.push("/settings"))}>Cài đặt</MenuItem>
                {isAdmin && (
                  <MenuItem icon={<ShieldCheck />} onClick={() => (close(), router.push("/admin"))}>Trang quản trị</MenuItem>
                )}
                <div className="my-1 h-px bg-border" />
                <MenuItem
                  icon={<LogOut />}
                  onClick={async () => {
                    close();
                    await signOut();
                    router.push("/login");
                  }}
                >
                  Đăng xuất
                </MenuItem>
              </>
            )}
          </Popover>
        )}

        {mode === "guest" && (
          <div className="ml-0.5 flex items-center gap-1.5 sm:ml-1 sm:gap-2">
            <Link
              href="/login"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[var(--radius-btn)] border border-border bg-card px-3 text-sm font-semibold text-fg transition-colors hover:bg-card-muted sm:h-10 sm:px-4"
            >
              <LogIn className="size-4 sm:hidden" />
              <span className="hidden sm:inline">Đăng nhập</span>
              <span className="sr-only sm:hidden">Đăng nhập</span>
            </Link>
            <Link
              href="/register"
              className="inline-flex h-9 items-center justify-center rounded-[var(--radius-btn)] bg-primary-strong px-3 text-sm font-semibold whitespace-nowrap text-primary-fg shadow-soft transition-[filter] hover:brightness-110 sm:h-10 sm:px-4"
            >
              Đăng ký
            </Link>
          </div>
        )}
      </div>
      <span className="hidden">{data.profile.theme}</span>
    </header>
  );
}

function MobileBottomNav({ onMore }: { onMore: () => void }) {
  const pathname = usePathname();
  const { openTask } = useQuickCreate();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {MOBILE_NAV.slice(0, 2).map((it) => {
        const active = it.href === "/" ? pathname === "/" : pathname.startsWith(it.href);
        const Icon = it.icon;
        return (
          <Link key={it.href} href={it.href} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px]", active ? "text-primary-strong" : "text-muted-fg")}>
            <Icon className="size-5" />
            {it.label}
          </Link>
        );
      })}
      <button onClick={() => openTask()} className="flex items-center justify-center" aria-label="Thêm nhiệm vụ">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary-strong text-primary-fg shadow-pop">
          <Plus className="size-5" />
        </span>
      </button>
      {MOBILE_NAV.slice(2, 3).map((it) => {
        const active = pathname.startsWith(it.href);
        const Icon = it.icon;
        return (
          <Link key={it.href} href={it.href} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px]", active ? "text-primary-strong" : "text-muted-fg")}>
            <Icon className="size-5" />
            {it.label}
          </Link>
        );
      })}
      <button onClick={onMore} className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-fg">
        <Menu className="size-5" />
        Thêm
      </button>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { ready } = useStore();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  useReminderScheduler();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawer(false);
  }, [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });
  };

  return (
    <div className="flex min-h-dvh">
      <AdminSideEffects />
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex",
          collapsed ? "w-[76px]" : "w-60",
        )}
      >
        <div className={cn("flex h-16 items-center px-6", collapsed && "justify-center px-0")}>
          <Link href="/">
            <Logo collapsed={collapsed} />
          </Link>
        </div>
        <SidebarContent collapsed={collapsed} />
        <button
          onClick={toggle}
          className="absolute top-20 -right-3 flex size-6 items-center justify-center rounded-full border border-border bg-card text-muted-fg shadow-soft hover:text-fg"
          aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
        >
          {collapsed ? <ChevronsRight className="size-3.5" /> : <ChevronsLeft className="size-3.5" />}
        </button>
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/35" onClick={() => setDrawer(false)} />
          <aside className="animate-in absolute inset-y-0 left-0 flex w-72 flex-col bg-sidebar shadow-pop">
            <div className="flex h-16 items-center justify-between px-5">
              <Logo />
              <Button variant="ghost" size="icon-sm" className="text-sidebar-fg hover:bg-sidebar-hover" onClick={() => setDrawer(false)} aria-label="Đóng menu">
                <X />
              </Button>
            </div>
            <div className="px-4 pb-3">
              <GlobalSearch />
            </div>
            <SidebarContent collapsed={false} onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenu={() => setDrawer(true)} />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-6 pb-28 md:px-8 md:pb-10">
          {ready ? (
            children
          ) : (
            <div className="flex h-[60vh] items-center justify-center text-sm text-muted-fg">
              <span className="mr-2 size-2 animate-pulse rounded-full bg-primary" /> Đang tải không gian của bạn…
            </div>
          )}
        </main>
      </div>
      <MobileBottomNav onMore={() => setDrawer(true)} />
    </div>
  );
}
