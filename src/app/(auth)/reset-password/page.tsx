"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/primitives";
import { AuthHeader, authErrorVi } from "@/components/auth/shared";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError("Mật khẩu cần tối thiểu 8 ký tự.");
    if (password !== confirm) return setError("Mật khẩu nhập lại không khớp.");
    const sb = getSupabase();
    if (!sb) return;
    setLoading(true);
    const { error } = await sb.auth.updateUser({ password });
    setLoading(false);
    if (error) return setError(authErrorVi(error.message));
    router.replace("/");
  };

  return (
    <div>
      <AuthHeader title="Đặt mật khẩu mới" subtitle={ready ? "Nhập mật khẩu mới cho tài khoản của bạn." : "Đang xác thực liên kết…"} />
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Mật khẩu mới" htmlFor="pw">
          <Input id="pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={!ready} />
        </Field>
        <Field label="Nhập lại mật khẩu" htmlFor="pw2">
          <Input id="pw2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={!ready} />
        </Field>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" disabled={!ready || loading}>
          {loading ? "Đang lưu…" : "Lưu mật khẩu"}
        </Button>
      </form>
    </div>
  );
}
