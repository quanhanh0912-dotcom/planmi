import { cn } from "@/lib/utils";

/** Logo tạm thời: biểu tượng lịch + dấu tích. Sẽ thay bằng file logo chính thức của Planmi. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-8", className)} aria-hidden>
      <rect x="3" y="6" width="34" height="31" rx="9" fill="var(--primary)" />
      <rect x="3" y="6" width="34" height="10" rx="5" fill="var(--primary-strong)" />
      <rect x="11" y="2.5" width="4" height="8" rx="2" fill="var(--primary-strong)" />
      <rect x="25" y="2.5" width="4" height="8" rx="2" fill="var(--primary-strong)" />
      <path d="M12.5 25.5 L18 30.5 L28 20" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function Logo({ collapsed = false, className }: { collapsed?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      {!collapsed && <span className="text-[19px] font-bold tracking-tight text-fg">Planmi</span>}
    </span>
  );
}
