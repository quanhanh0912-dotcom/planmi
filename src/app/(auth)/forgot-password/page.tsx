"use client";

import Link from "next/link";
import { useState } from "react";
import { getSupabase, siteUrl, supabaseConfigured } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/primitives";
import { AuthHeader, NotConfigured, authErrorVi } from "@/components/auth/shared";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setLoading(true);
    setError("");
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${siteUrl()}/reset-password` });
    setLoading(false);
    if (error) return setError(authErrorVi(error.message));
    setSent(true);
  };

  return (
    <div>
      <AuthHeader title="Quên mật khẩu" subtitle="Nhập email đã đăng ký, chúng tôi sẽ gửi liên kết đặt lại mật khẩu." />
      <NotConfigured />
      {sent ? (
        <p className="rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-fg">
          Nếu email <b>{email}</b> đã đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu trong vài phút.
        </p>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Email" htmlFor="email">
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button type="submit" size="lg" disabled={loading || !supabaseConfigured}>
            {loading ? "Đang gửi…" : "Gửi liên kết"}
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="text-primary-strong hover:underline">
          ← Quay lại đăng nhập
        </Link>
      </p>
    </div>
  );
}
