"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { getSupabase, setRememberMe, siteUrl, supabaseConfigured } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/primitives";
import { AuthHeader, GoogleIcon, NotConfigured, authErrorVi } from "@/components/auth/shared";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setLoading(true);
    setError("");
    setRememberMe(remember);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (error) return setError(authErrorVi(error.message));
    router.replace("/");
  };

  const google = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setRememberMe(remember);
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${siteUrl()}/auth/callback` } });
    if (error) setError(authErrorVi(error.message));
  };

  return (
    <div>
      <AuthHeader title="Chào mừng trở lại 👋" subtitle="Đăng nhập để tiếp tục kế hoạch của bạn." />
      <NotConfigured />
      <Button variant="outline" className="w-full" onClick={google} disabled={!supabaseConfigured}>
        <GoogleIcon /> Đăng nhập với Google
      </Button>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-fg">
        <span className="h-px flex-1 bg-border" /> hoặc <span className="h-px flex-1 bg-border" />
      </div>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@email.com" />
        </Field>
        <Field label="Mật khẩu" htmlFor="password">
          <div className="relative">
            <Input id="password" type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" />
            <button type="button" onClick={() => setShow(!show)} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-fg" aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2">
            <Checkbox size="sm" checked={remember} onChange={setRemember} /> Ghi nhớ đăng nhập
          </label>
          <Link href="/forgot-password" className="text-primary-strong hover:underline">
            Quên mật khẩu?
          </Link>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" disabled={loading || !supabaseConfigured}>
          {loading ? "Đang đăng nhập…" : "Đăng nhập"}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-fg">
        Chưa có tài khoản?{" "}
        <Link href="/register" className="font-medium text-primary-strong hover:underline">
          Đăng ký miễn phí
        </Link>
      </p>
      <p className="mt-2 text-center text-sm">
        <Link href="/" className="text-muted-fg hover:text-fg">
          Dùng thử không cần tài khoản →
        </Link>
      </p>
    </div>
  );
}
