import { cn } from "@/lib/utils";

/** Logo tạm thời: biểu tượng lịch + dấu tích. Sẽ thay bằng file logo chính thức của Planmi. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-8", className)} aria-hidden>
      <rect x="3" y="6" width="34" height="31" rx="9" fill="#92FF5F" />
      <rect x="11" y="2.5" width="4" height="8" rx="2" fill="#0F3B27" stroke="#92FF5F" strokeWidth="1.2" />
      <rect x="25" y="2.5" width="4" height="8" rx="2" fill="#0F3B27" stroke="#92FF5F" strokeWidth="1.2" />
      <path d="M12.5 23.5 L18 28.5 L28 18" stroke="#0F3B27" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function Logo({ collapsed = false, className, onDark = false }: { collapsed?: boolean; className?: string; onDark?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      {!collapsed && <span className={cn("text-[19px] font-bold tracking-tight", onDark ? "text-sidebar-fg" : "text-fg")}>Planmi</span>}
    </span>
  );
}
