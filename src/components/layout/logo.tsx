/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/utils";

/** Logo chính thức Planmi (file gốc: public/brand/logo-original.png) */
export function LogoMark({ className }: { className?: string }) {
  return <img src="/brand/mark.png" alt="Planmi" className={cn("size-8 shrink-0", className)} />;
}

export function Logo({ collapsed = false, className }: { collapsed?: boolean; className?: string }) {
  if (collapsed) return <LogoMark className={className} />;
  return (
    <span className={cn("flex items-center", className)}>
      <img src="/brand/logo.png" alt="Planmi" className="h-7 w-auto dark:hidden" />
      <img src="/brand/logo-dark.png" alt="Planmi" className="hidden h-7 w-auto dark:block" />
    </span>
  );
}
