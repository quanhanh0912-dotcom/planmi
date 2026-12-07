"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { supabaseConfigured } from "@/lib/supabase";

export function authErrorVi(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login credentials")) return "Email hoặc mật khẩu không đúng.";
  if (m.includes("email not confirmed")) return "Email chưa được xác thực. Hãy kiểm tra hộp thư của bạn.";
  if (m.includes("user already registered")) return "Email này đã được đăng ký.";
  if (m.includes("password should be at least")) return "Mật khẩu cần tối thiểu 6 ký tự.";
  if (m.includes("rate limit")) return "Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.";
  if (m.includes("same password") || m.includes("different from the old")) return "Mật khẩu mới phải khác mật khẩu cũ.";
  if (m.includes("unable to validate email") || m.includes("invalid format")) return "Email không hợp lệ.";
  return msg;
}

export function AuthHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="mb-7">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {subtitle && <p className="mt-1.5 text-sm text-muted-fg">{subtitle}</p>}
    </div>
  );
}

export function NotConfigured() {
  if (supabaseConfigured) return null;
  return (
    <div className="mb-5 flex gap-2.5 rounded-xl bg-info-soft px-4 py-3 text-sm text-fg">
      <Info className="mt-0.5 size-4 shrink-0 text-info" />
      <p>
        Tài khoản sẽ hoạt động khi máy chủ Planmi được kết nối. Trong lúc chờ, bạn có thể{" "}
        <Link href="/" className="font-medium text-primary-strong underline">
          dùng thử ngay
        </Link>{" "}
        – dữ liệu được lưu trên trình duyệt và tự chuyển vào tài khoản khi bạn đăng ký.
      </p>
    </div>
  );
}

export function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z" />
    </svg>
  );
}
