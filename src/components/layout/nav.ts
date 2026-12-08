import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckSquare,
  Flower2,
  Home,
  NotebookPen,
  UserRound,
  Repeat,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Target,
  Timer,
  Trophy,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Giai đoạn phát triển; > 1 nghĩa là chưa có trong bản hiện tại */
  phase: number;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  { label: "Tổng quan", items: [{ href: "/", label: "Trang chủ", icon: Home, phase: 1 }] },
  {
    label: "Lập kế hoạch",
    items: [
      { href: "/planner", label: "Kế hoạch", icon: Target, phase: 1 },
      { href: "/tasks", label: "Nhiệm vụ", icon: CheckSquare, phase: 1 },
      { href: "/calendar", label: "Lịch cá nhân", icon: CalendarDays, phase: 1 },
      { href: "/habits", label: "Thói quen", icon: Repeat, phase: 1 },
    ],
  },
  {
    label: "Không gian",
    items: [
      { href: "/focus", label: "Pomodoro", icon: Timer, phase: 1 },
      { href: "/notes", label: "Ghi chú", icon: NotebookPen, phase: 1 },
      { href: "/library", label: "Tài liệu", icon: BookOpen, phase: 1 },
    ],
  },
  {
    label: "Tiến trình",
    items: [
      { href: "/analytics", label: "Thống kê", icon: BarChart3, phase: 1 },
      { href: "/garden", label: "Khu vườn", icon: Flower2, phase: 1 },
      { href: "/achievements", label: "Thành tựu", icon: Trophy, phase: 1 },
    ],
  },
  {
    label: "Khám phá",
    items: [
      { href: "/shop", label: "Cửa hàng", icon: ShoppingBag, phase: 1 },
      { href: "/community", label: "Cộng đồng", icon: Users, phase: 1 },
      { href: "/rooms", label: "Phòng học chung", icon: Video, phase: 1 },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = { href: "/settings", label: "Cài đặt", icon: Settings, phase: 1 };

export const MOBILE_NAV: NavItem[] = [
  NAV[0].items[0],
  NAV[1].items[1],
  NAV[2].items[0],
  NAV[1].items[2],
];

export const ALL_ITEMS = [...NAV.flatMap((g) => g.items), SETTINGS_ITEM, { href: "/profile", label: "Hồ sơ cá nhân", icon: UserRound, phase: 1 }, { href: "/admin", label: "Quản trị", icon: ShieldCheck, phase: 1 }];
