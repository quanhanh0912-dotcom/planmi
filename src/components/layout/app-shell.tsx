"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bell,
  CalendarPlus,
  CheckSquare,
  ChevronsLeft,
  ChevronsRight,
  Coins,
  Flame,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Target,
  X,
} from "lucide-react";
import { cn, fmt, formatClock, LEVEL_LABEL } from "@/lib/utils";
import { useStore } from "@/store/store";
import { useFocus } from "@/components/focus/focus-provider";
import { Logo } from "./logo";
import { MOBILE_NAV, NAV, SETTINGS_ITEM, type NavItem } from "./nav";
import { useQuickCreate } from "./quick-create";
import { useReminderScheduler, useUpcoming } from "./reminders";
import { MenuItem, Popover } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

const COLLAPSE_KEY = "planmi:sidebar-collapsed";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "🌱";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, url, className }: { name: string; url?: string | null; className?: string }) {
  if (url)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className={cn("size-9 rounded-full object-cover", className)} referrerPolicy="no-referrer" />;
  return (
    <span className={cn("flex size-9 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-fg", className)}>
      {initials(name)}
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
      className={cn(
        "group flex items-center gap-3 rounded-[10px] px-3 py-2 text-sm transition-colors",
        active ? "bg-sidebar-active font-semibold text-sidebar-active-fg" : "text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg",
        collapsed && "justify-center px-0",
      )}
    >
      <Icon className="size-[18px] shrink-0" />
      {!collapsed && (
        <>
          <span className="flex-1 truncate">{item.label}</span>
          {item.phase > 1 && <span className={cn("rounded-full px-1.5 py-px text-[10px]", active ? "bg-sidebar-active-fg/10" : "bg-sidebar-hover text-sidebar-muted")}>Sắp có</span>}
        </>
      )}
    </Link>
  );
}

function SidebarContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { user, displayName, mode } = useStore();
  return (
    <div className="flex h-full flex-col">
      <nav className="sidebar-scroll flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {NAV.map((g) => (
          <div key={g.label}>
            {!collapsed ? (
              <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-sidebar-muted/70 uppercase">{g.label}</p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-sidebar-border" />
            )}
            <div className="space-y-0.5">
              {g.items.map((it) => (
                <NavLink key={it.href} item={it} collapsed={collapsed} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="space-y-1 border-t border-sidebar-border p-3">
        <NavLink item={SETTINGS_ITEM} collapsed={collapsed} onNavigate={onNavigate} />
        <Link
          href={mode === "guest" ? "/login" : "/settings"}
          onClick={onNavigate}
          className={cn("flex items-center gap-3 rounded-[10px] p-2 hover:bg-sidebar-hover", collapsed && "justify-center")}
        >
          <Avatar name={displayName} url={user?.avatarUrl} />
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-sidebar-fg">{displayName || (mode === "guest" ? "Khách" : "Bạn")}</p>
              <p className="truncate text-xs text-sidebar-muted">{mode === "guest" ? "Chế độ dùng thử · Đăng nhập" : "Tài khoản cá nhân"}</p>
            </div>
          )}
        </Link>
      </div>
    </div>
  );
}

function GlobalSearch() {
  const { data } = useStore();
  const { openTask, openGoal, openEvent } = useQuickCreate();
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
    ];
  }, [q, data, openTask, openGoal, openEvent]);

  return (
    <Popover
      open={open && q.trim().length > 0}
      onOpenChange={setOpen}
      align="start"
      className="w-full min-w-80"
      trigger={() => (
        <label className="relative flex h-10 w-full items-center">
          <Search className="pointer-events-none absolute left-3 size-4 text-muted-fg" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder="Tìm nhiệm vụ, mục tiêu, sự kiện…"
            className="h-10 w-full rounded-[var(--radius-btn)] border border-transparent bg-card-muted pr-3 pl-9 text-sm text-fg placeholder:text-muted-fg focus:border-border focus:bg-card focus:outline-none"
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
  const { derived, data, updateProfile, user, mode, signOut, displayName } = useStore();
  const { openTask, openGoal, openEvent } = useQuickCreate();
  const upcoming = useUpcoming();
  const router = useRouter();
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const [, force] = useState(0);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-bg/85 px-4 backdrop-blur md:px-6">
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
        <div className="flex items-center gap-1 rounded-full bg-card px-2.5 py-1.5 text-sm font-semibold shadow-soft ring-1 ring-border" title="Số xu hiện có">
          <Coins className="size-4 text-[#C99A3B]" />
          <span className="tabular">{derived.coins.total}</span>
        </div>

        <Popover
          trigger={({ toggle }) => (
            <Button size="icon" onClick={toggle} aria-label="Tạo nhanh" className="hidden sm:inline-flex">
              <Plus />
            </Button>
          )}
        >
          {(close) => (
            <>
              <MenuItem icon={<CheckSquare />} onClick={() => (close(), openTask())}>Nhiệm vụ mới</MenuItem>
              <MenuItem icon={<Target />} onClick={() => (close(), openGoal())}>Mục tiêu mới</MenuItem>
              <MenuItem icon={<CalendarPlus />} onClick={() => (close(), openEvent())}>Sự kiện mới</MenuItem>
            </>
          )}
        </Popover>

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

        <Popover
          trigger={({ toggle }) => (
            <button onClick={toggle} aria-label="Tài khoản" className="rounded-full ring-offset-2 ring-offset-bg hover:ring-2 hover:ring-border">
              <Avatar name={displayName} url={user?.avatarUrl} />
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="px-2.5 py-2">
                <p className="text-sm font-medium">{mode === "guest" ? "Chế độ dùng thử" : displayName}</p>
                <p className="text-xs text-muted-fg">{mode === "guest" ? "Dữ liệu đang lưu trên trình duyệt này" : user?.email}</p>
              </div>
              <div className="my-1 h-px bg-border" />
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
              {mode === "guest" ? (
                <MenuItem icon={<LogIn />} onClick={() => (close(), router.push("/login"))}>Đăng nhập / Đăng ký</MenuItem>
              ) : (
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
              )}
            </>
          )}
        </Popover>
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
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col bg-sidebar transition-[width] duration-200 md:flex",
          collapsed ? "w-[76px]" : "w-64",
        )}
      >
        <div className={cn("flex h-16 items-center px-5", collapsed && "justify-center px-0")}>
          <Link href="/">
            <Logo collapsed={collapsed} onDark />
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
              <Logo onDark />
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
