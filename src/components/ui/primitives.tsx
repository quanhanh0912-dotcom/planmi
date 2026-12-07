"use client";

import { forwardRef, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Check } from "lucide-react";
import { cn, COLOR_OPTIONS } from "@/lib/utils";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[var(--radius-card)] border border-border bg-card shadow-soft", className)} {...props} />;
}

export function CardHeader({
  title,
  icon,
  action,
  className,
  subtitle,
  tone,
}: {
  title: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
  subtitle?: ReactNode;
  /** Màu nhấn: hiển thị icon trong ô tròn màu nhạt */
  tone?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 px-5 pt-5 pb-3", className)}>
      <div className={cn("flex min-w-0 items-center", tone ? "gap-3" : "gap-2")}>
        {icon &&
          (tone ? (
            <span
              className="flex size-11 shrink-0 items-center justify-center rounded-[14px] [&_svg]:size-[22px]"
              style={{ background: `color-mix(in srgb, ${tone} 16%, transparent)`, color: tone }}
            >
              {icon}
            </span>
          ) : (
            <span className="text-primary [&_svg]:size-5">{icon}</span>
          ))}
        <div className="min-w-0">
          <h2 className="truncate text-lg leading-tight font-bold">{title}</h2>
          {subtitle && <p className="mt-0.5 truncate text-sm text-muted-fg">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

const fieldBase =
  "w-full rounded-[var(--radius-btn)] border border-border bg-card px-3 text-sm text-fg placeholder:text-muted-fg/70 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(fieldBase, "h-10", className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...props },
  ref,
) {
  return <textarea ref={ref} className={cn(fieldBase, "min-h-20 py-2 leading-relaxed", className)} {...props} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, ...props }, ref) {
  return <select ref={ref} className={cn(fieldBase, "h-10 pr-8", className)} {...props} />;
});

export function Label({ className, ...props }: HTMLAttributes<HTMLLabelElement> & { htmlFor?: string }) {
  return <label className={cn("mb-1.5 block text-xs font-medium text-muted-fg", className)} {...props} />;
}

export function Field({ label, children, className, htmlFor }: { label: string; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

export function Badge({
  className,
  color,
  children,
  variant = "soft",
}: {
  className?: string;
  color?: string;
  children: ReactNode;
  variant?: "soft" | "outline";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        variant === "outline" ? "border border-border text-muted-fg" : !color && "bg-secondary text-secondary-fg",
        className,
      )}
      style={color && variant === "soft" ? { background: `color-mix(in srgb, ${color} 16%, transparent)`, color } : undefined}
    >
      {children}
    </span>
  );
}

export function Progress({ value, className, color }: { value: number; className?: string; color?: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-secondary", className)} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${v * 100}%`, background: color }} />
    </div>
  );
}

export function Checkbox({
  checked,
  onChange,
  className,
  label,
  size = "md",
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  className?: string;
  label?: string;
  size?: "sm" | "md";
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border-2 transition-colors",
        size === "md" ? "size-5" : "size-4",
        checked ? "border-primary bg-primary text-primary-fg" : "border-border-strong hover:border-primary",
        className,
      )}
    >
      {checked && <Check className={size === "md" ? "size-3" : "size-2.5"} strokeWidth={3} />}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; icon?: ReactNode }[];
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div className={cn("inline-flex rounded-[var(--radius-btn)] bg-card-muted p-1", className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-[8px] font-medium whitespace-nowrap transition-colors [&_svg]:size-4",
            size === "md" ? "px-3 py-1.5 text-sm" : "px-2.5 py-1 text-xs",
            value === o.value ? "bg-card text-fg shadow-soft" : "text-muted-fg hover:text-fg",
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {COLOR_OPTIONS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Màu ${c}`}
          onClick={() => onChange(c)}
          className={cn("size-7 rounded-full ring-offset-2 ring-offset-card transition", value.toLowerCase() === c.toLowerCase() && "ring-2 ring-fg/40")}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-10 text-center", className)}>
      {icon && <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-fg [&_svg]:size-6">{icon}</div>}
      <p className="text-[17px] font-bold">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-fg">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[28px] leading-tight font-extrabold tracking-tight sm:text-[32px]">{title}</h1>
        {description && <p className="mt-1.5 text-[15px] text-muted-fg">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
