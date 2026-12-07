"use client";

import Link from "next/link";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { getSupabase, siteUrl, supabaseConfigured } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/primitives";
import { AuthHeader, GoogleIcon, NotConfigured, authErrorVi } from "@/components/auth/shared";
import { useRouter } from "next/navigation";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError("Mật khẩu cần tối thiểu 8 ký tự.");
    if (password !== confirm) return setError("Mật khẩu nhập lại không khớp.");
    const sb = getSupabase();
    if (!sb) return;
    setLoading(true);
    setError("");
    const { data, error } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim() }, emailRedirectTo: `${siteUrl()}/auth/callback` },
    });
    setLoading(false);
    if (error) return setError(authErrorVi(error.message));
    if (data.session) router.replace("/");
    else setSent(true);
  };

  const google = async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${siteUrl()}/auth/callback` } });
    if (error) setError(authErrorVi(error.message));
  };

  if (sent)
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-secondary text-secondary-fg">
          <MailCheck className="size-7" />
        </div>
        <AuthHeader title="Kiểm tra hộp thư của bạn" subtitle={<>Chúng tôi đã gửi liên kết xác thực đến <b>{email}</b>. Nhấn vào liên kết để kích hoạt tài khoản.</>} />
        <Link href="/login" className="text-sm text-primary-strong hover:underline">
          Quay lại đăng nhập
        </Link>
      </div>
    );

  return (
    <div>
      <AuthHeader title="Tạo tài khoản Planmi 🌱" subtitle="Lưu tiến trình học tập và đồng bộ trên mọi thiết bị." />
      <NotConfigured />
      <Button variant="outline" className="w-full" onClick={google} disabled={!supabaseConfigured}>
        <GoogleIcon /> Đăng ký với Google
      </Button>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-fg">
        <span className="h-px flex-1 bg-border" /> hoặc <span className="h-px flex-1 bg-border" />
      </div>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Tên của bạn" htmlFor="name">
          <Input id="name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Quỳnh Anh" />
        </Field>
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@email.com" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mật khẩu" htmlFor="pw">
            <Input id="pw" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tối thiểu 8 ký tự" />
          </Field>
          <Field label="Nhập lại" htmlFor="pw2">
            <Input id="pw2" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" disabled={loading || !supabaseConfigured}>
          {loading ? "Đang tạo tài khoản…" : "Đăng ký"}
        </Button>
        <p className="text-center text-xs text-muted-fg">Dữ liệu dùng thử trên trình duyệt này sẽ được chuyển vào tài khoản mới.</p>
      </form>
      <p className="mt-6 text-center text-sm text-muted-fg">
        Đã có tài khoản?{" "}
        <Link href="/login" className="font-medium text-primary-strong hover:underline">
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
