"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [msg, setMsg] = useState("Đang xác thực tài khoản…");
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return router.replace("/");
    const err = new URLSearchParams(window.location.search).get("error_description");
    if (err) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMsg(`Không thể xác thực: ${err}`);
      return;
    }
    const { data } = sb.auth.onAuthStateChange((_e, session) => {
      if (session) router.replace("/");
    });
    const t = setTimeout(async () => {
      const { data: s } = await sb.auth.getSession();
      if (s.session) router.replace("/");
      else setMsg("Liên kết đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.");
    }, 4000);
    return () => {
      data.subscription.unsubscribe();
      clearTimeout(t);
    };
  }, [router]);
  return <p className="text-center text-sm text-muted-fg">{msg}</p>;
}
